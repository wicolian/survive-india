# Practise a real talk from Cowork

1. Open **Connectors** and choose **Add custom MCP server**.
2. Name it **Survive India**. For the description, enter “Practise three lines for a real conversation.”
3. Set **Server URL** to `https://survive.kelashik.in/mcp`. Choose **No sign-in** under **Authentication**.
4. Keep it private and choose **Add and Test**. The form can stay open for a minute without a message.
   Check **Manage Connectors** before adding it again. It may already be saved.
5. Give your agent access to the connector. For reusable instructions, see the [practice skill](../cowork/SKILL.md).
6. Ask “I need to ask my landlord to fix the tap tomorrow. Help me practise in Kannada, with English meanings.”
   In a new chat, Cowork may ask you to choose **Use** for Survive India, then **Continue**.

In our first chat, Cowork called `practise_talk`, showed the three lines and offered **Practise out loud**.
It changed one character in the long link, so the game could not open it. With the short link, a Tamil talk
about loud music opened with the same three lines.

The new link has a ten-character code after `#`. It opens the same lines for 7 days.
Anyone with the link can read them. Leave out personal details and keep the link private.
The game stores an encrypted copy of the talk and a hash of the code. The daily cleanup deletes expired rows.

`practise_talk` uses the game's public budget and daily limit per address. People calling through one
Sarvam address share that limit. If the budget runs out or the game cannot save the talk, the link
carries only the wish. Tap it in the game to request new lines when practice is available.
`check_words` is free. It shows similar words the ear knows, without listening to you.

For a local check with mock Sarvam, run `python3 crates/edge/eval/mcp.py` from the repo root.
