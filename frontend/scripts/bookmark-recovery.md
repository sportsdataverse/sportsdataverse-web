# Rehearse recovery across two local bookmark stores

Run the following from frontend with the locked Node dependencies, Node 24, uv, Python 3.12 or newer and a local PostgreSQL 16 installation. Use an ordinary user and an isolated temporary directory. If the pinned Python dependencies are already cached, add the uv option `--offline`.

```sh
uv run --script scripts/bookmark-recovery.py /path/to/postgresql/bin
```

The script creates two separate loopback clusters with temporary roles. It generates all records locally. It does not read MongoDB, use hosted settings, execute stored query text or import an application route. It stops the clusters and discards the temporary data and archive after the run. Do not provide a data directory or a database address.

1. The original writer records 252 events, including erasure. A committed stop closes its write path before replay. Both servers stop after the first 50 events reach the receiver. The script saves an encrypted cold copy of the sealed source.
2. After restart the receiver resumes from its own durable position. A mismatched run, a missing event and a one-microsecond discrepancy each block progress. The receiver can only become the simulated writer after complete data, owner and removal comparisons.
3. The new writer records a deletion, an account erasure and a new save, then closes. The original store consumes all three events. The script takes that store offline, verifies that the new writer stays closed and discards the in-use original store from the exercise.
4. The script verifies rejection of a damaged archive and restores the earlier encrypted copy into a fresh directory. The previous checkpoint prevents premature reopening. Reverse replay must preserve the erasure and deleted identifiers, then accept a new save from the remaining owner. The reported time includes local archive verification, extraction, database startup and replay.
5. With both original servers stopped, a second exercise restores the source at event 252 and the sealed journal at event 255 from separately encrypted copies. Before starting either copy, the harness restricts connections to a pre-provisioned recovery role and checks that both former accounts are refused on each copy. The replay subprocess receives only the two distinct recovery credentials. It checks that neither role owns the database or has administrator rights, that the journal cannot be deleted, and that the sender cannot be reopened. Repeating the replay must preserve position 255, the erased owners and the deleted identifiers. The second timing includes verification and startup of both copies, denial checks and replay.

## Limits

The input is a complete synthetic journal starting at zero. This complements the [bounded snapshot exercise](bookmark-stream.md). The temporary sender keeps every journal entry until teardown. The full comparison fits in memory. The source recovery role can modify synthetic data to apply replay. The journal role has a limited column grant for row locking. The harness operates both processes, holds the generated archive keys and retains original credentials for negative tests. A person controlling PostgreSQL files can also change its authentication rules. This demonstrates database role separation on one machine. It cannot fence an arbitrary restored writer, prove independent human or storage custody or establish automatic failover. Durable recovery requires external writer authority and independently retained, access-controlled, erasure-aware backups and journals.

Explore stores the authenticated login as owner. The legacy list sorts on creation time alone and returns up to 200 results. Its delete path expects an ObjectId. The staging reader uses synthetic actor IDs and UUIDs, orders ties on UUID and generates fresh UUIDs for new saves. Verify identity binding, public link conversion in both directions including new saves, and boundary tie behavior before evaluating a real switch. Blog bookmarks are browser-local and outside this exercise.
