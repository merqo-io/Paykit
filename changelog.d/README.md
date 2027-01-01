# Changelog fragments

Add one file per change: `changelog.d/<slug>.<added|changed|removed|fixed|security>.md`, holding one or more bullets that start with `- `. A push that changes source code needs one.

A test-only change uses `changed`: CI rejects a `fixed` fragment without a test that fails on the base branch.
