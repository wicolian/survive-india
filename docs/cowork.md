# Practise a real talk from Cowork

These are setup steps for the connector. A live call from Cowork still needs a check.

1. In Cowork, open **Connectors** and choose **Add custom MCP server**.
2. Name it **Survive India**. For the description, enter “Practise three lines for a real conversation.”
3. Set **Server URL** to `https://survive.kelashik.in/mcp`. Choose **No sign-in** under **Authentication**.
4. Keep it private and choose **Add and Test**. Look for `practise_talk` and `check_words`.
5. Give your agent access to the connector. For reusable instructions, see the [practice skill](../cowork/SKILL.md).
6. Ask “I need to ask my landlord to fix the tap tomorrow. Help me practise in Kannada, with English meanings.”
   Open the practice link and compare all three lines with the answer.

Leave out personal details. The link holds the signed talk after `#`. Anyone with the link can read it.
The game checks the signature and opens the same talk for up to 30 days. It does not ask the model to write it again.

`practise_talk` uses the game's public budget and daily limit per address. People calling through one
Sarvam address share that limit. When the budget runs out, the link carries only the wish, for a later tap.
`check_words` is free. It shows similar words the ear knows, without listening to you.

For a local check with mock Sarvam, run `python3 crates/edge/eval/mcp.py` from the repo root.
