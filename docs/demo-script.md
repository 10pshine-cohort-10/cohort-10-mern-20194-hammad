# Inkwell demo script (about 5 minutes)

A click-through for showing the app to mentors. It covers the features built so far (steps 1
to 30 of the [roadmap](ROADMAP.md)).

## Before the demo (5 minutes beforehand)

1. Make sure MongoDB is running (Atlas, Docker or the local service).
2. From the repo root, reset the demo data and start both apps:

   ```bash
   npm run seed
   npm run dev
   ```

3. Open <http://localhost:5173> in a private window, so no old session is restored.
4. Arrange the screen: the browser on one side, the terminal running `npm run dev` on the
   other (the Pino logs appear there).
5. Have a second terminal open at the repo root, and the GitHub pull requests page open in
   another tab.

## 1. Sign up (0:00 to 0:45)

1. On the **Sign up** tab, type a name and an email, then a weak password such as `short`.
   Point out the inline messages ("Password must be at least 8 characters") and the
   show/hide password button.
2. Fix the password (for example `Mentor123`) and submit. The dashboard opens with the empty
   state, because a new account has no notes.
3. In the terminal, point out the `user.registered` log line. It has the `userId` and a
   `reqId`, but no email or password: the app never logs passwords, tokens, cookies or note
   content.

4. Point out the banner asking to confirm the email address. If Mailpit is running (see the README),
   open <http://localhost:8025>, click the link in the email, and watch the banner disappear in the
   first tab by itself.

## 2. Log out and log in (0:45 to 1:30)

1. Open the user menu (initials, top right) and choose **Log out**.
2. On **Log in**, enter `demo@inkwell.dev` with a wrong password. Show the error message and
   the `user.login_failed` warning in the terminal (it logs only the email's domain).
3. Log in with `demo@inkwell.dev` / `Demo1234`. The dashboard shows the 10 seeded notes, newest
   first, with formatted previews, and the sidebar lists the **Personal** and **Work** labels.
4. Reload the page: you stay logged in (the session is an httpOnly cookie, restored through
   `GET /api/auth/me`).

## 3. Create, edit and delete a rich-text note (1:30 to 3:00)

1. Click **Take a note…**. In the editor, add a title and some text, then use the toolbar:
   bold, a heading, a bullet list, a quote, and a link (`Ctrl+K`).
2. Press `Ctrl+S` (or **Save**). The new note appears first in the grid. Show `note.created`
   in the terminal.
3. Open the note again, change a line, then press **Cancel** (or `Esc`). The app asks before
   discarding unsaved changes; choose to keep editing, then save. Show `note.updated`.
4. Pin a note (the pin on its card): it moves to a **Pinned** section. Archive another one and
   press **Undo** in the message that appears.
5. Delete the note you created from its card. It disappears right away; show `note.trashed`.
   Open **Trash** in the sidebar: the note says how many days it has left. Restore it, delete it
   again, then **Delete forever**.
6. Give a note a colour (the palette on its card), then open it and pick another colour in the
   editor. Use **More actions → Make a copy** on a card; the copy appears first. Drag a card to
   a new place, reload, and show the order was kept (`notes.reordered` in the terminal). For
   keyboard users: Tab to a card's move handle, press `Space`, the arrow keys, then `Space`.
7. Open **Work** in the sidebar: only the work notes show. On a card, open **More actions → Change
   labels**, type `Urgent` and press `Enter`: the label is created and added (the chip appears).
   Then **Edit labels** in the sidebar: rename `Urgent` to `Today` (the chips follow) and delete
   it (the notes stay). Show `label.created` and `note.labels_set` in the terminal.
8. Open **Groceries**, a checklist: tick an item on its card (it moves under "completed items").
   Open it, press `Enter` after an item to add one, `Backspace` in an empty item to delete it,
   and drag an item by its handle. Then open a text note and press **Show checkboxes** (the
   list icon at the bottom left): each line becomes an item. **Hide checkboxes** turns them back.
9. On a card, open **More actions → Remind me** and pick a time two minutes ahead. Open
   **Reminders** in the sidebar and carry on: when it falls due, a message appears within about a
   minute, the time turns red, and the terminal shows `reminder.due`.
10. Open a note, press the **paperclip** and choose a picture and a PDF: both show their progress,
    then the picture becomes the card's banner. Download the PDF, then remove it. Show
    `note.attachment_added` in the terminal (kind and size, never the file name). Needs the
    Cloudinary keys in `backend/.env`.
11. Type `plan` in the search bar. The grid narrows to the matching notes as you type, with the
    match highlighted in the title and `?q=plan` in the address bar. Press `Esc` to clear it,
    then open **Filter** and sort by title.
12. In the top bar, press the **theme** button to step through dark, light and system, and the
    **view** button to show the notes as a list. Refresh the page: both are remembered, with no
    white flash. They are saved to the account, so another browser gets them after login.
13. On a card, open **More actions → Download as…** and pick Markdown, then open the file. On the
    **Profile** page, **Export all notes** saves everything to one JSON file.
14. Log in to the same account in a second browser (or a private window) and put the two side by
    side. Create, colour or delete a note in one: the other follows at once. The terminal shows
    `socket.connected` for each.
15. Optional: narrow the window to show the sidebar turning into a drawer and the grid
    reflowing.
16. Optional: open the user menu, then **Profile**, to show the note counts, the password form and
    the delete-account check. Don't change the demo password (`npm run seed` restores it).

## 4. Validation error from the API (3:00 to 3:45)

The forms check input in the browser, so call the API directly to show the server's checks.
In the second terminal, run:

```bash
node -e "fetch('http://localhost:5000/api/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'A',email:'not-an-email',password:'short'})}).then(async r=>console.log(r.status,JSON.stringify(await r.json(),null,2)))"
```

Point out:

- status `400` and the standard error shape `{ success: false, error: { code:
"VALIDATION_ERROR", message, details }, requestId }`;
- one entry in `details` per bad field (`name`, `email`, `password`), from the zod schemas;
- the same `requestId` on the `warn` log line in the dev terminal, which ties a user's error
  report to the server logs.

Or show it without the terminal: open <http://localhost:5000/api/docs>, the page that documents
every request, choose **POST /auth/register**, **Try it out**, spoil the example and **Execute**.

## 5. Tests (3:45 to 4:30)

In the second terminal:

```bash
npm test
```

While it runs: the backend has unit tests for every layer (controllers, services and
repositories with fakes) plus integration tests against an in-memory MongoDB; the frontend has
Jest + React Testing Library tests for every component and page. Both sides are above 80%
coverage (`npm run test:coverage`).

## 6. Code review with CodeRabbit (4:30 to 5:00)

Open pull request **#2** (`chore(backend): bootstrap Express with Pino logging, MongoDB
connection and health check`) on GitHub:

1. Show CodeRabbit's review comments on the **Files changed** tab.
2. Show the commit `fix: address CodeRabbit review (#2)` that answers them.
3. Mention the workflow: one roadmap step per branch and pull request, CI (typecheck, lint,
   format, tests, build) on every pull request, and a CodeRabbit review on each.

## If something goes wrong

- **The dashboard is empty for the demo account:** run `npm run seed` again.
- **Login fails with a network error:** the backend is not running, or MongoDB is down. Check
  the dev terminal.
- **`npm test` is slow the first time:** the backend downloads a MongoDB binary for its
  integration tests. Run it once before the demo.
