# Gunner learning core

Run deploy-learning-core.sh as the VPS administrator with learning_core.py, learning_patch.py and test_learning_core.py alongside it. Requires the installed Research Desk and existing backup controller. The installer patches a copy of the installed runtime. It checks the candidate offline, verifies a SQLite backup and checks for pending jobs before recreating the gateway. Avoid sending requests during the switch. A failed activation triggers an attempt to restore the prior Compose file and image. No database tables are dropped. The backup covers SQLite, not the model files or vector volume.

## Private chat acceptance

Send each line separately. Replace ID with the identifier Gunner returns and NEW with the new correction ID.

    Learning help
    Learning propose Training | Sample pattern | Woodland | Director test
    Learning show ID
    Learning approve ID
    Learning check ID | What is the sample pattern?
    Learning correct ID | Desert | Director correction
    Learning approve NEW
    Learning recall Sample pattern
    Learning history
    Learning metrics
    Learning archive NEW

Before approval new notes are pending. After correction, the old record is superseded. Archive preserves history. Learning verify ID records the Director's attestation. Use Learning dispute ID to remove an item from automatic retrieval. Approval or verification renews the 180-day window. Learning stale lists items awaiting renewal. Learning conflicts detects different values for the same normalized subject and key, not semantic contradictions across unrelated notes.

Learning cite SUBJECT | NOTE | RESEARCH-JOB-ID references completed private research. Learning evidence ID | RESEARCH-JOB-ID compares the note with archived excerpts by normalized substring. Inspect sources manually before verifying. Learning journal SUBJECT | NOTE | SOURCE adds a pending journal entry. Learning link ID | RELATION | ID records a directed link. Recall can follow one hop in either direction. Learning topics counts current records per subject. Learning find WORDS and Learning show ID include historical states. Learning history lists the most recent 30 events with chat job IDs.

Learning rate last | wrong | topic or Learning rate last | correct rates the last non-learning chat response. Replace last with a job ID from the latest 100 completed chats to target one. Only the latest rating per response counts. Learning metrics reports 7/30 day counts and all-time repeated error tags. Learning check ID | QUESTION measures whether a chosen note was retrieved in the first three positions. No independent accuracy claims.

The gateway retains chat transcripts. Never enter credentials. Learning commands run within authenticated owner sessions. Use the existing Recall memory: TOPIC for conversation history and earlier approved notes. The new tables are separate and additive. The 180-day rule applies to new learning records, not existing records. Matching is lexical, with up to three records in chat context. The model can still make mistakes. No background training, outbound feeds or expanded administrative access.
