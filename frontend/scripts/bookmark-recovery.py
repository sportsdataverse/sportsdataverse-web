# /// script
# requires-python = ">=3.12"
# dependencies = ["cryptography==51.0.1", "psycopg[binary]==3.3.4"]
# ///
"""Cold restore and journal replay on two synthetic loopback clusters."""

import io
import multiprocessing
import os
import secrets
import socket
import subprocess
import sys
import tarfile
import tempfile
from contextlib import ExitStack, contextmanager
from pathlib import Path
from time import monotonic

import psycopg
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = Path(__file__).resolve().parents[1]
DB = "sdv_bookmark_trial"


def system_env():
    return {
        k: os.environ[k]
        for k in ("PATH", "SystemRoot", "ComSpec", "TEMP", "TMP", "LANG")
        if k in os.environ
    }


def trial_env():
    env = system_env()
    env.update(BOOKMARK_TRIAL_RUN="local", NODE_ENV="test")
    with socket.socket() as source, socket.socket() as peer:
        for prefix, sock in [
            ("BOOKMARK_TRIAL_", source),
            ("BOOKMARK_TRIAL_PEER_", peer),
        ]:
            sock.bind(("127.0.0.1", 0))
            env[prefix + "PORT"] = str(sock.getsockname()[1])
            env[prefix + "OWNER"] = secrets.token_hex(24)
            env[prefix + "SITE"] = secrets.token_hex(24)
    return env


def run(env, *args):
    subprocess.run(args, env=env, cwd=ROOT, check=True)


def connect(env, prefix, database=DB, site=False, autocommit=False):
    return psycopg.connect(
        host="127.0.0.1",
        hostaddr="127.0.0.1",
        user="sdv_site_client" if site else "bookmark_trial",
        dbname=database,
        password=env[prefix + ("SITE" if site else "OWNER")],
        port=int(env[prefix + "PORT"]),
        autocommit=autocommit,
        sslmode="disable",
        connect_timeout=3,
    )


@contextmanager
def cluster(env, binaries, data, peer=False, restore=False):
    prefix = "BOOKMARK_TRIAL_PEER_" if peer else "BOOKMARK_TRIAL_"
    port = env[prefix + "PORT"]
    if not restore:
        owner = env[prefix + "OWNER"]
        password_file = data.with_suffix(".pw")
        password_file.write_text(owner)
        run(
            system_env(),
            binaries / "initdb",
            "-U",
            "bookmark_trial",
            "-D",
            data,
            "-E",
            "UTF8",
            "--locale=C",
            "--auth=scram-sha-256",
            "--pwfile=" + str(password_file),
        )
        password_file.unlink()
    ctl = binaries / "pg_ctl"
    run(
        system_env(),
        ctl,
        "-w",
        "-D",
        data,
        "-o",
        f"-h 127.0.0.1 -p {port}",
        "-l",
        data.with_suffix(".log"),
        "start",
    )
    try:
        if not restore:
            with connect(env, prefix, "postgres", autocommit=True) as c:
                c.execute("CREATE DATABASE sdv_bookmark_trial")
                c.execute(
                    "CREATE ROLE sdv_site_client LOGIN PASSWORD "
                    + psycopg.sql.Literal(env[prefix + "SITE"]).as_string(c)
                )
            with connect(env, prefix, autocommit=True) as c:
                c.execute("CREATE SCHEMA sdv_site")
                for f in ["lib/neon/schema.sql", "scripts/bookmark-stream.sql"]:
                    c.execute((ROOT / f).read_text(encoding="utf-8"))
        yield
    finally:
        run(system_env(), ctl, "-w", "-D", data, "stop")


def backup(source, path, context):
    # A sealed, stopped cluster. Never store the disposable key in the archive.
    key = AESGCM.generate_key(bit_length=256)
    nonce = secrets.token_bytes(12)
    plain = io.BytesIO()
    with tarfile.open(fileobj=plain, mode="w:gz") as archive:
        archive.add(source, arcname="pg")
    path.write_bytes(nonce + AESGCM(key).encrypt(nonce, plain.getvalue(), context))
    return key


def recover(path, key, dest, context):
    data = path.read_bytes()
    try:
        AESGCM(key).decrypt(data[:12], data[12:-1], context)
    except InvalidTag:
        pass
    else:
        raise RuntimeError("Damaged archive accepted")
    # A different recovery key must never unlock even an intact backup.
    try:
        AESGCM(AESGCM.generate_key(bit_length=256)).decrypt(data[:12], data[12:], context)
    except InvalidTag:
        pass
    else:
        raise RuntimeError("Unexpected recovery key accepted")
    try:
        AESGCM(key).decrypt(data[:12], data[12:], context + b"-different-run")
    except InvalidTag:
        pass
    else:
        raise RuntimeError("Wrong recovery context accepted")
    plain = AESGCM(key).decrypt(data[:12], data[12:], context)
    with tarfile.open(fileobj=io.BytesIO(plain), mode="r:gz") as archive:
        archive.extractall(dest, filter="data")
    # The tar data filter may normalize permissions on POSIX.
    (dest / "pg").chmod(0o700)


def isolated():
    if any(k.startswith(("PG", "BOOKMARK_TRIAL_")) for k in os.environ):
        raise RuntimeError("Unexpected database environment in custody worker")


def seal_worker(output, source, archive, context):
    # Only this process and the preassigned receiver see this one-time key.
    with output:
        isolated()
        output.send_bytes(backup(source, archive, context))


def release_worker(channel, input_pipe, source, archive, context, destinations):
    with channel:
        isolated()
        with input_pipe:
            key = input_pipe.recv_bytes(32)
        if len(key) != 32:
            raise RuntimeError("Incomplete key transfer")
        channel.send_bytes(b"sealed")
        for dest in destinations:
            while True:
                if channel.recv_bytes(16) != b"release" or dest.exists():
                    raise RuntimeError("Unexpected recovery request")
                # Only the first rehearsal restores inside the active directory.
                # Final releases wait for disposal of *both* original stores.
                if dest.parent != source.parent and source.parent.exists():
                    channel.send_bytes(b"held")
                    continue
                recover(archive, key, dest, context)
                channel.send_bytes(b"ready")
                break


@contextmanager
def custody_archive(source, archive, *destinations):
    # Spawn rather than fork, including on POSIX. Other copies' keys and the
    # controller's PostgreSQL credentials must never be inherited in memory.
    ctx = multiprocessing.get_context("spawn")
    parent, child = ctx.Pipe()
    receiver, sender = ctx.Pipe(duplex=False)
    context = archive.name.encode("ascii") + secrets.token_bytes(16)
    worker = ctx.Process(
        target=release_worker,
        args=(child, receiver, source, archive, context, destinations),
    )
    sealer = ctx.Process(target=seal_worker, args=(sender, source, archive, context))

    def expect(status):
        if not parent.poll(90) or parent.recv_bytes(16) != status:
            raise RuntimeError("Custody worker failed to verify the requested copy")

    def release(*, expect_hold=False):
        parent.send_bytes(b"release")
        expect(b"held" if expect_hold else b"ready")

    try:
        worker.start()
        receiver.close()
        child.close()
        sealer.start()
        sender.close()
        expect(b"sealed")
        sealer.join(timeout=10)
        if sealer.exitcode != 0:
            raise RuntimeError("Archive process still active or failed")
        yield release
        worker.join(timeout=10)
        if worker.exitcode != 0:
            raise RuntimeError("Incomplete custody handoff")
    finally:
        for endpoint in (parent, child, receiver, sender):
            endpoint.close()
        for process in (sealer, worker):
            if process.pid is not None:
                if process.is_alive():
                    process.kill()
                process.join()
            process.close()


def provision(env, prefix, password, peer):
    with connect(env, prefix) as db:
        db.execute(
            "CREATE ROLE bookmark_custodian LOGIN PASSWORD "
            + psycopg.sql.Literal(password).as_string(db)
        )
        db.execute("""
            GRANT USAGE ON SCHEMA trial, sdv_site TO bookmark_custodian;
            GRANT SELECT ON trial.control, trial.relay, trial.owners, trial.removed,
                sdv_site.bookmark_owners TO bookmark_custodian;
        """)
        if peer:
            # SELECT FOR UPDATE needs one updatable column. Never grant phase,
            # position, journal or roster changes on the sealed sender.
            db.execute("""
                GRANT UPDATE(expected) ON trial.control TO bookmark_custodian;
                GRANT SELECT ON trial.events, sdv_site.bookmarks TO bookmark_custodian;
                GRANT SELECT(actor,erased) ON sdv_site.members TO bookmark_custodian;
                CREATE POLICY recovery ON sdv_site.members FOR SELECT
                    TO bookmark_custodian USING (true);
                CREATE POLICY recovery ON sdv_site.bookmarks FOR SELECT
                    TO bookmark_custodian USING (true);
            """)
        else:
            db.execute("""
                GRANT SELECT ON trial.mapped TO bookmark_custodian;
                GRANT SELECT,INSERT,DELETE,UPDATE(doc) ON trial.legacy TO bookmark_custodian;
                GRANT UPDATE(erased) ON trial.owners TO bookmark_custodian;
                GRANT INSERT ON trial.removed, trial.events TO bookmark_custodian;
                GRANT UPDATE(phase, applied, newest) ON trial.control TO bookmark_custodian;
            """)


def custody_test(binaries, root, env, copies):
    restricted = {k: v for k, v in env.items() if not k.endswith(("_OWNER", "_SITE"))}
    for prefix, password, dest in copies:
        restricted[prefix + "CUSTODIAN"] = password
        # A physical backup also restores the old accounts. Quarantine before startup.
        (dest / "pg" / "pg_hba.conf").write_text(
            f"host {DB} bookmark_custodian 127.0.0.1/32 scram-sha-256\n",
            encoding="ascii",
        )
    with (
        cluster(restricted, binaries, root / "journal" / "pg", peer=True, restore=True),
        cluster(restricted, binaries, root / "rollback" / "pg", restore=True),
    ):
        for prefix, *_ in copies:
            for site in (False, True):
                try:
                    with connect(env, prefix, site=site):
                        raise RuntimeError("Previous credentials still accepted")
                except psycopg.OperationalError as exc:
                    if "pg_hba.conf" not in str(exc):
                        raise
        run(
            dict(restricted, BOOKMARK_TRIAL_RELAY="custody"),
            "node",
            "--test",
            "test/bookmarkRelay.test.ts",
        )


def rehearse(binaries, root):
    env = trial_env()
    rollback, journal = root / "rollback", root / "journal"
    writer, reader = secrets.token_hex(24), secrets.token_hex(24)

    def test(phase):
        run(
            dict(env, BOOKMARK_TRIAL_RELAY=phase),
            "node",
            "--test",
            "test/bookmarkRelay.test.ts",
        )

    with ExitStack() as custodians:
        with tempfile.TemporaryDirectory(dir=root) as active:
            source, peer = Path(active) / "source", Path(active) / "peer"
            restored = Path(active) / "restored"
            with cluster(env, binaries, peer, peer=True):
                with cluster(env, binaries, source):
                    test("start")
                    provision(env, "BOOKMARK_TRIAL_", writer, peer=False)
                release_source = custodians.enter_context(
                    custody_archive(source, root / "source.enc", restored, rollback)
                )
            with cluster(env, binaries, peer, peer=True, restore=True):
                with cluster(env, binaries, source, restore=True):
                    test("forward")
                    test("reverse")
                test("unavailable")
                provision(env, "BOOKMARK_TRIAL_PEER_", reader, peer=True)
            release_journal = custodians.enter_context(
                custody_archive(peer, root / "journal.enc", journal)
            )
            with cluster(env, binaries, peer, peer=True, restore=True):
                started = monotonic()
                release_source()
                with cluster(env, binaries, restored / "pg", restore=True):
                    test("restore")
                    print(
                        f"Local encrypted restore through verified replay: {monotonic() - started:.2f}s"
                    )

            release_source(expect_hold=True)
            release_journal(expect_hold=True)
            if rollback.exists() or journal.exists():
                raise RuntimeError("Early release wrote recovery data")
            print("Both custody workers refused an early final release")

        # Remove all three disposable data directories before either final release.
        if Path(active).exists():
            raise RuntimeError("Original stores still available")
        started = monotonic()
        release_source()
        release_journal()
    # Both key processes must have exited successfully before server startup.
    custody_test(
        binaries,
        root,
        env,
        [
            ("BOOKMARK_TRIAL_", writer, rollback),
            ("BOOKMARK_TRIAL_PEER_", reader, journal),
        ],
    )
    print(f"Two cold copies through non-owner replay: {monotonic() - started:.2f}s")


if __name__ == "__main__":
    if (
        len(sys.argv) != 2
        or os.getenv("VERCEL")
        or os.getenv("NODE_ENV") == "production"
    ):
        raise SystemExit(
            "Supply the local PostgreSQL bin directory in a disposable test environment"
        )
    # Child interpreters inherit only the minimal operating system context.
    keep = system_env()
    os.environ.clear()
    os.environ.update(keep)
    with tempfile.TemporaryDirectory(prefix="bookmark-recovery-") as tmp:
        rehearse(Path(sys.argv[1]).resolve(strict=True), Path(tmp))
