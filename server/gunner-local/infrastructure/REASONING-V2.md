# Gunner reasoning V2

Use deploy-reasoning-v2.sh with reasoning_v2.py and test_reasoning_v2.py in the same directory on the idle V1 host. The script checks the V1 source digest, runs offline container tests, verifies a SQLite backup, and replaces only the gateway. Failed activation attempts to restore the prior Compose configuration and image. Keep the release directory. For manual rollback restore compose.before.yaml to the original project and recreate only gunner with the existing deployment environment. No model, CPU, access policy, or schema changes. SQLite backups exclude model weights and vector data.

## Acceptance in private chat

1. Send **Reasoning V2 audit** for an in-memory replay of the latest completed V1 run for this owner and model among the latest 20. Familiar formats measure rule coverage. No stored scores are rewritten.
2. Send **Run reasoning V2** once. Send **Continue reasoning V2** after each group until 100. Each item is committed separately. Send **New reasoning V2** for another run after completion.
3. Use **Reasoning V2 report**, **Reasoning V2 mistakes**, **Reasoning V2 item 1**, and **Reasoning V2 history**. Each item saves the original and assisted decisions, the V2 decision, evidence and change in correctness. Verify 40 math, 30 logic and 30 reading items. Compare all three columns on the same run. Review every wrong answer, abstention and correct-to-wrong change.
4. Try **Verify choices: Ella edited report 5. Jess signed it. Who edited it? | Jess | Ella | Unknown** and **Calculate 3/4 of 28**. Ordinary chat recognizes only supported full sentences. Unsupported language can still reach ordinary model chat. Use Verify choices for explicit checks. Unsupported questions there retain the rotated second pass, with disagreement yielding abstention.

## Interpretation

Each run generates new instances from shared templates. Some prompts may recur across runs. This is an internal test, not an independent external evaluation. Seventy items have exact rules, including arithmetic, single implications, short order constraints and explicit text extraction. Thirty additional items test the unchanged model pathway. The model line is a subset. The local key is excluded from model requests. The 90/100 goal is provisional. Also compare wrong counts and coverage. No weight training occurs.

The raw estimate uses the prior complete V1 run for this owner and model. Each confidence bin needs ten attempts. The estimate is (correct + 1)/(attempts + 2), frozen at the first saved item. Brier comparisons use only eligible raw attempts on fresh items. No estimate applies to assisted answers or unrelated chat. Choice alerts compare selection versus key frequency among attempts, flagging gaps of at least 15 percentage points after 30 attempts. These are diagnostic heuristics.
