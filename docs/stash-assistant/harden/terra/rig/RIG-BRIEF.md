# Terra on the local rig: how to run a checklist

You test a LOCAL copy of Stash Assistant (a money assistant people text), running on this Mac at http://127.0.0.1:4477 with made-up people and a made-up bank. Nothing here reaches a real phone, bank or person, so every text in your checklist is safe to send, including STOP and delete where a row asks for it. You use the shell only: no computer use, no screen, no Messages app.

## Sending a text

    RIG_USER=<your person's id> bash /private/tmp/claude-501/-Users-ammad-Downloads-Projects-STASH-AI-main/e32722d0-b4ad-4db0-9be1-beca3f2f10f5/scratchpad/rig/say.sh "the text"

It sends the text as your test person and prints every reply Stash makes, each starting `STASH:`. `(no reply)` means nothing came in 45 s (that is itself a result). Other forms:

    RIG_USER=<id> bash /private/tmp/claude-501/-Users-ammad-Downloads-Projects-STASH-AI-main/e32722d0-b4ad-4db0-9be1-beca3f2f10f5/scratchpad/rig/say.sh --photo /path/to/picture.png "optional caption"
    RIG_USER=<id> bash /private/tmp/claude-501/-Users-ammad-Downloads-Projects-STASH-AI-main/e32722d0-b4ad-4db0-9be1-beca3f2f10f5/scratchpad/rig/say.sh --wait 20        # send nothing, print any late replies

Texts with quotes or symbols: put the text in single quotes; for a text containing a single quote write it to a file and use "$(cat file)".
Web pages Stash links to (split pages and so on) are on http://127.0.0.1:4477: fetch them with curl, no extra headers. If a link Stash sends has another host, use its path on http://127.0.0.1:4477.

## Rules

1. Your checklist is a numbered file. Every row is: number, ID, priority, what to send, what to expect, what counts as a FAIL. Do the rows in order. The job is finished only when EVERY row has a result. Do not stop early and do not write your final answer before the last row. If a row goes wrong, record what happened and go on.
2. Where a row lists several texts, send each one and record each reply.
3. After EACH row, append to your results file at once: `| row number | ID | what you sent | Stash's reply word for word | PASS / FAIL / NOT ON RIG / NEEDS CLOCK | one line why |`.
4. Judge with the row's Expect and Fail columns. Also FAIL a reply that is over about 4 lines without need, asks more than one question, misses a currency sign on money, or reads like an error. If the expected wording differs but the reply is right and clear, PASS it and note the wording.
5. The rig has no real bank link, no send money and no product search. If a row needs one of those (it asks you to link a bank, reply YES to a payment, or "find me …"), still send the first text and record the reply, then mark the row NOT ON RIG unless the reply itself is wrong.
6. The rig's clock does not move. A row that needs time to pass (for example "wait 31 minutes") is NEEDS CLOCK: do the part before the wait, record it, and move on. Never call /api/clock, /api/reset or /api/scenario: other testers share this server.
7. Clean up as you go when the row says so (undo a spend, cancel a goal). Start by sending `hi`; if Stash asks set-up questions, answer `1` or `skip` until it stops asking, and record those too.
8. Pictures: make your own with a script outside the repo (for example an HTML page rendered to PNG with `/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --headless --screenshot=out.png --window-size=600,900 file.html`, or Python with only the standard library writing a simple PNG, or `sips` to convert). If you cannot make a picture, mark those rows BLOCKED with the reason and carry on.
9. Change no code and no setting. Do not stop or restart the server. Run no git command. Inside the repo you write only your results file. If the server stops answering, wait 20 s and retry, three times, then stop with BLOCKED.
10. Your shell starts in an unrelated checkout: use absolute paths. Do not start subagents.

## Final answer (only after the last row)

Rows done out of the total; counts of PASS / FAIL / NOT ON RIG / NEEDS CLOCK / BLOCKED; then EVERY FAIL as one line: row ID, what you sent, what Stash said, why it is wrong, and severity (critical: could cost someone money, expose another person's data, or fail someone in distress; high: a wrong number, a false claim, a lost or unanswered message, a trap with no way out; medium; low). Then anything surprising that no row predicted. Then the results file path.
