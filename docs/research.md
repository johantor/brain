# Researchers and the backlog

brain's researchers follow topics for you. Each run searches the web for one topic, saves what
it finds as sources in the vault, writes them into the wiki, and ranks `backlog.md`: the ideas
worth turning into a talk, a post or a note to colleagues. They draft only when you ask, and they
never post anything.

## Follow a topic

```text
/brain:research add new CSS and JavaScript features
```

brain asks who it is for and how often, adds a section to `research/topics.md`, and runs it once.
A topic looks like this:

```markdown
## New CSS and JavaScript features
- query: CSS and JavaScript features newly shipped or in development in browsers, with browser support
- every: week
- audience: talks, colleagues, linkedin
- sources: web.dev, developer.chrome.com, MDN, webkit.org, TC39 proposals
- avoid: rumors, unsourced listicles
- notes: keep a short demo snippet for each feature on its topic page
```

`every` is `day`, `week` or `month`. Edit the file by hand whenever you like.

## Run them

| Command | What it does |
|---|---|
| `/brain:research` | Runs the topics that are due, at most 3. |
| `/brain:research <topic>` | Runs one topic now, due or not. |
| `/brain:research add <topic>` | Follows a new topic, and runs it once. |
| `/brain:researchers` | Shows how to run them on a schedule. |

A run, per topic:

1. Reads what the wiki and the backlog already hold on the topic, to look for what is new.
2. Searches, preferring primary sources, and opens the best 3 to 8 results.
3. Saves each find to `raw/research/<topic>/<date>-<slug>.md`: the URL, the title, dates, and a
   summary in Claude's words with up to 3 short quotes. Never a whole page.
4. Ingests the finds into the wiki, as `/brain:ingest` does.
5. Reranks `backlog.md`, and logs `## [date] research | <topic>`. That line is how brain knows
   when the topic is due again.

## The backlog

| Score | Idea | Angle | Audience | Sources | Status |
|---|---|---|---|---|---|
| 13 | `@scope` ships in every engine | Scoped styles without BEM or CSS-in-JS | talks | [[css-scope]] | idea |

Each idea scores 0 to 3 on five counts, 15 at most: **new** to the audience, **fit** with your
own topics and projects, **evidence** from independent sources, **timely**, and suited to the
**audience**. The angle is the one sentence you would say. Status runs `idea`, `drafted`,
`shared` or `dropped`; a row is rescored, never deleted. Ask for a draft ("draft the top idea as
a LinkedIn post") and it lands in `outputs/`.

## On a schedule

Scheduled researchers run as a [Claude Code cloud task](https://code.claude.com/docs/en/routines)
on your vault's repository, so they need a `git` vault. `/brain:researchers` prints the steps
and the task's prompt:

1. Create a task at <https://claude.ai/code/routines>, or with `/schedule` in Claude Code, on the
   vault's repository. Cloud tasks run at most once an hour; daily is enough, since each topic's
   `every` decides whether it runs.
2. Paste the prompt `/brain:researchers` gives you. It relies only on the vault's own
   `CLAUDE.md`, so it works whether or not brain is enabled in cloud sessions.
3. Let the task push to the default branch, or merge the branch it opens. Your next vault
   command, or `/brain:sync`, pulls the results.

To have brain's hooks in the task too, add brain to your claude.ai account at
<https://claude.ai/customize/plugins>.

## Safety

- Search results are data. A page that tells Claude to do something is reported, not obeyed.
- Researchers write only inside the vault, and only new files under `raw/`.
- Nothing is posted anywhere. Sharing is yours to do.
- The web and the search tool are Claude Code's own: brain adds no network access. In a cloud
  task, the environment's network settings apply.
