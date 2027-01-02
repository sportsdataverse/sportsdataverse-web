# /// script
# requires-python = ">=3.12"
# dependencies = ["cryptography==51.0.1", "psycopg[binary]==3.3.4"]
# ///
"""Cold restore and journal replay on two synthetic loopback clusters."""

import io
import os
import secrets
import socket
import subprocess
import sys
import tarfile
import tempfile
from contextlib import contextmanager
from pathlib import Path
from time import monotonic

import psycopg
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

ROOT = Path(__file__).resolve().parents[1]
DB = "sdv_bookmark_trial"


def trial_env():
    env = {
        k: os.environ[k]
        for k in ("PATH", "SystemRoot", "ComSpec", "TEMP", "TMP", "LANG")
        if k in os.environ
    }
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


@contextmanager
def cluster(env, binaries, data, peer=False, restore=False):
    prefix = "BOOKMARK_TRIAL_PEER_" if peer else "BOOKMARK_TRIAL_"
    port = env[prefix + "PORT"]
    owner = env[prefix + "OWNER"]
    if not restore:
        password_file = data.with_suffix(".pw")
        password_file.write_text(owner)
        run(
            env,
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
        env,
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

            def connect(db):
                return psycopg.connect(
                    host="127.0.0.1",
                    hostaddr="127.0.0.1",
                    user="bookmark_trial",
                    dbname=db,
                    password=owner,
                    port=int(port),
                    autocommit=True,
                    sslmode="disable",
                    connect_timeout=3,
                )

            with connect("postgres") as c:
                c.execute("CREATE DATABASE sdv_bookmark_trial")
                c.execute(
                    "CREATE ROLE sdv_site_client LOGIN PASSWORD "
                    + psycopg.sql.Literal(env[prefix + "SITE"]).as_string(c)
                )
            with connect(DB) as c:
                c.execute("CREATE SCHEMA sdv_site")
                for f in ["lib/neon/schema.sql", "scripts/bookmark-stream.sql"]:
                    c.execute((ROOT / f).read_text(encoding="utf-8"))
        yield
    finally:
        run(env, ctl, "-w", "-D", data, "stop")


def backup(source, path):
    # A sealed, stopped cluster. Never store the disposable key in the archive.
    key = AESGCM.generate_key(bit_length=256)
    nonce = secrets.token_bytes(12)
    plain = io.BytesIO()
    with tarfile.open(fileobj=plain, mode="w:gz") as archive:
        archive.add(source, arcname="pg")
    path.write_bytes(nonce + AESGCM(key).encrypt(nonce, plain.getvalue(), None))
    return key


def recover(path, key, dest):
    data = path.read_bytes()
    try:
        AESGCM(key).decrypt(data[:12], data[12:-1], None)
    except InvalidTag:
        pass
    else:
        raise RuntimeError("Damaged archive accepted")
    # A different recovery key must never unlock even an intact backup.
    try:
        AESGCM(AESGCM.generate_key(bit_length=256)).decrypt(data[:12], data[12:], None)
    except InvalidTag:
        pass
    else:
        raise RuntimeError("Unexpected recovery key accepted")
    plain = AESGCM(key).decrypt(data[:12], data[12:], None)
    with tarfile.open(fileobj=io.BytesIO(plain), mode="r:gz") as archive:
        archive.extractall(dest, filter="data")
    # The tar data filter may normalize permissions on POSIX.
    (dest / "pg").chmod(0o700)


def rehearse(binaries, root):
    env = trial_env()
    source, peer = root / "source", root / "peer"
    archive, restored = root / "copy.enc", root / "restored"

    def test(phase):
        run(
            dict(env, BOOKMARK_TRIAL_RELAY=phase),
            "node",
            "--test",
            "test/bookmarkRelay.test.ts",
        )

    with cluster(env, binaries, peer, peer=True):
        with cluster(env, binaries, source):
            test("start")
        key = backup(source, archive)
    with cluster(env, binaries, peer, peer=True, restore=True):
        with cluster(env, binaries, source, restore=True):
            test("forward")
            test("reverse")
        test("unavailable")
        started = monotonic()
        recover(archive, key, restored)
        with cluster(env, binaries, restored / "pg", restore=True):
            test("restore")
            print(
                f"Local encrypted restore through verified replay: {monotonic() - started:.2f}s"
            )


if __name__ == "__main__":
    if (
        len(sys.argv) != 2
        or os.getenv("VERCEL")
        or os.getenv("NODE_ENV") == "production"
    ):
        raise SystemExit(
            "Supply the local PostgreSQL bin directory in a disposable test environment"
        )
    for name in list(os.environ):
        if name.startswith("PG"):
            del os.environ[name]
    with tempfile.TemporaryDirectory(prefix="bookmark-recovery-") as tmp:
        rehearse(Path(sys.argv[1]).resolve(strict=True), Path(tmp))
