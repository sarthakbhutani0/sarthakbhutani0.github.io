# My website

![The home page. On the right a dark server rack with five servers, four named after a job and one for guests, filled with labelled modules and wired to a strip with coloured plugs and a red switch. On the left it says: I keep things running.](docs/home.webp)

This is my portfolio. The home page is a server rack you can play with. Every server is a job I've had and every module in it is something I learned there. Unplug a job and its modules have to find free bays in the other servers. There's a blog, a list of everything I know and am still learning, a few labs you can play, and an admin where I write it all.

It costs nothing to run. GitHub Pages serves it, a free Supabase project holds the words, GitHub Actions builds and deploys it, and UptimeRobot says so when it's down.

## How it fits together

```mermaid
flowchart LR
  You -- push code --> Actions[GitHub Actions]
  You -- write in the admin --> Database[(Supabase)]
  Database -- new words --> Actions
  Actions -- checks, builds, deploys --> Pages[GitHub Pages]
  Pages -- finished pages --> Visitor
  Database -. "anything newer, questions, messages" .-> Visitor
  UptimeRobot -. looks every five minutes .-> Pages
  UptimeRobot -.-> Database
```

Every page is built ahead of time and is a plain file by the time somebody asks for it. That's fast, search engines can read it, and the site stays up when the database is asleep. Once a page is open it asks the database whether there's anything newer. So an edit is on the site as soon as you save it, and the files catch up within the hour.

## Put it online

The order matters, because the third step sets up something the fourth one uses.

1. Pick the address. GitHub makes it from the repository's name, which you can change under **Settings > General**. A repository called `site` lives at `https://<you>.github.io/site/`. One called `<you>.github.io` lives at `https://<you>.github.io/`, which is as short as it gets without buying a domain.
2. Make the repository public, at the bottom of the same page. A free account can't publish a private one. Everybody can then read all of it, including old commits and the drafts in `content/seed.json`.
3. Under **Settings > Pages**, set Source to **GitHub Actions**. GitHub also makes an environment called `github-pages` that only `main` can use. The secrets for the database go in there later.
4. Merge into `main`. The Deploy workflow does the rest and finishes with a link to the site.

You now have the site with the starter content from `content/seed.json`. The posts in there are drafts, so the blog stays out of sight until you publish one. You do that in the admin, which comes with the database, further down.

## Lock the repository

Once it's public, anybody can read it and send you a pull request, but nobody can change it. These switches make that harder still. They're all under **Settings**.

| Where | What to switch on | Why |
| --- | --- | --- |
| **Rules > Rulesets**, a new branch ruleset for `main` | Require a pull request before merging. Require status checks to pass, with `Types, lint and unit tests` and `Database and browser tests` in the list. Block force pushes. | Nothing gets onto the site without passing the tests, not even with a stolen token. |
| **Actions > General** | Require approval for all external contributors. Under Workflow permissions, read repository contents. | Strangers can't start anything by themselves. |
| **Advanced Security** | Dependabot alerts, push protection, private vulnerability reporting | You hear about holes in a package, GitHub refuses a push with a password in it, and people have a private way to tell you what they found. |

And turn on two-step sign-in for your GitHub and Supabase accounts. Whoever gets into those has everything.

## Connect the database

1. Make a free project at [supabase.com](https://supabase.com). When it asks for a database password, use letters and numbers only, because other symbols break the address you need in step 4. Keep the password somewhere safe.
2. Under **Authentication > Sign In / Providers**, switch off **Allow new users to sign up**. The deploy stops if you forget. Then open **Email** in the same place, leave **Confirm email** on and switch on **Require current password when updating**.
3. Under **Authentication > Users**, add a user with an email address and a long password, and tick **Auto Confirm User**. If you have an address that isn't public anywhere, use that one. It's half of what somebody needs to get in.
4. In the repository on GitHub, open **Settings** and add two secrets and two variables.

   | Where | Name | Value |
   | --- | --- | --- |
   | Environments > github-pages > Add environment secret | `SUPABASE_DB_URL` | Press **Connect** at the top of the Supabase project and copy the one called **Session pooler**. Put the password from step 1 in place of the part in square brackets, brackets included. |
   | The same place | `ADMIN_EMAIL` | The address from step 3. Whoever signs in with it owns the site. |
   | Secrets and variables > Actions > Variables | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project id>.supabase.co`. **Connect** shows it too, when you choose **Next.js** under **Framework**. |
   | The same place | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | It's in the line below that one, and starts with `sb_publishable_`. All your keys are under **Settings > API Keys** in Supabase. |

   There's also a tab for secrets next to the variables. Don't use that one: every branch could read them there, and in the environment only `main` can.

   The two variables aren't secret, every visitor's browser gets them. The key that starts with `sb_secret_` is another matter. The site never needs it, and the deploy stops if it finds it here.
5. Open **Actions > Deploy** and press **Run workflow**. It makes the tables, copies the starter content in and makes you the owner. If a setting is missing or mixed up, it stops before touching anything and tells you which one.
6. Go to `/admin/` on your site, sign in, and turn on two-step sign-in under **Settings > Sign-in**.

## Watch it with UptimeRobot

1. Make a free account at [uptimerobot.com](https://uptimerobot.com).
2. Under **Integrations & API > API**, create the Main API key.
3. Add it to the `github-pages` environment as `UPTIMEROBOT_API_KEY`, like the other secrets, and run Deploy once more.

That makes two monitors, one for the site and one for the database. Both are checked every five minutes, and you get an email when one goes down. The second one also keeps the database awake: Supabase pauses a free project after a quiet week.

A note on your phone when somebody writes to you is a separate thing. That's in the admin, under **Settings > Phone alerts**.

## Day to day

| To do this | Go here in the admin |
| --- | --- |
| Write a post | **Posts**. It's a draft until you publish it, and you can give it a date in the future. |
| Answer somebody | **Messages** and **Questions**. The overview shows who's waiting. |
| Change the home page | **Home page** |
| Add a job, a project, a skill or a certification | **Work**, **Projects**, **Skills**, **Certifications**. The résumé and its PDF are made from these. |
| Put something back the way it was | **History**, on everything you can edit. Deleted things are at the bottom of their list. |
| Share a post right away | Press **Rebuild now** on the overview first, or LinkedIn won't find the page yet. The button needs a token, see **Settings > Rebuilding**. |
| Find anything | Ctrl+K |
| Keep a copy | **Settings > Backup**. The free database plan makes none of its own. |

Colours, type and layout are in the code. The colours of the pages are at the top of `src/app/globals.css`, and the six for the modules are in `src/lib/areas.ts`.

## When something breaks

| What you see | What to do |
| --- | --- |
| Deploy failed | Open the run under **Actions**. The red lines say what's wrong. The site is still up, with the version from before. |
| Deploy worked, but the site looks wrong | Open the pull request that did it, press **Revert** and merge that. |
| The admin says the database isn't answering | Open the project in Supabase. If it's paused, press **Resume project**. You have a year to do that. |
| You can't sign in, or you lost the phone with the codes | Delete your account under **Authentication > Users** in Supabase and add it again with the same address. Nothing you wrote is tied to it. |
| The content is a mess | **Settings > Backup > Restore from a file**. A backup has everything you've written. It doesn't have uploads or messages. |
| A password or key got out | For `SUPABASE_DB_URL`, reset the database password in Supabase and update the secret. For the UptimeRobot key and the GitHub token, delete them where you made them and make new ones. |
| GitHub says it switched off a scheduled workflow | It does that after 60 days without a commit. Switch it back on under **Actions**. |

## What runs by itself

| Workflow | When | What it does |
| --- | --- | --- |
| Checks | On every push to a branch | Types, lint, unit tests, attacks on a copy of the database, and a browser that plays through the finished site and makes sure everybody can use it |
| Deploy | On every push to `main`, or by hand | All of that again, unless exactly this code is online already. Then it updates the database, builds, deploys, looks at the live site in a real browser, tells Bing what changed and updates the monitors. |
| Watch for new content | Twice an hour | Rebuilds the site if the database has something newer |
| Upkeep | Twice a month | Looks for dead links and for packages with a known security hole |

Dependabot also opens a pull request once a month with newer versions of everything.

## Work on the code

You need Node 22.18 or newer.

```bash
npm install
npm run dev    # http://localhost:3000, with the starter content
```

For the admin you need Docker too.

```bash
npm run db     # starts Supabase on your machine and tells you the login
npm run dev    # http://localhost:3000/admin/
```

To run what the pipeline runs:

```bash
npm run typecheck && npm run lint && npm test
npm run test:db
npm run test:build && npm run test:e2e
```

The last two lines use the local database. They put your local content back afterwards, but they do empty its messages and visitor counts. The browser tests get a build of their own, with most of the drafts published, so that there's a blog to test.

| Folder | What's in it |
| --- | --- |
| `src/app` | One file for each kind of page |
| `src/components` | What visitors see |
| `src/admin` | What the owner sees |
| `src/labs` | The rules of the labs, without the drawing |
| `src/lib` | What both sides share, such as the shape of the content |
| `supabase/migrations` | The database: its tables, who may do what, and the functions visitors can call |
| `scripts` | What happens before, after and around a build |
| `tests` | Unit, database and browser tests |
| `content/seed.json` | The starter content. Not used any more once there's a database. |

## Is it safe?

Visitors can't reach a single table. Their browser may call ten database functions, and each of those decides for itself what to hand out and how often. Only a confirmed account with the owner's address can change anything, and once two-step sign-in is on, a password alone isn't enough. A sign-in belongs to one tab and ends when that's closed, unless you ask to stay signed in, and once a session has ended the database takes nothing from it any more. The tests try to get around all of this on every push. Every deploy compares the rules and functions of the real database with the ones in here, in case somebody loosened one by hand.

The database password only goes to a server that can prove it's Supabase's, and only runs on `main` get to see it.

Whatever people type is only ever shown as text. Behind that is a second wall: every page tells the browser to run nothing but its own code. The browser tests switch that wall off and type code into every box, and then test the wall by itself.

Some things are out of the site's hands:

- Whoever gets into your GitHub or Supabase account has everything.
- To a browser, everything under `<you>.github.io` is one site. Code in another project of yours there could get at the admin's sign-in, most easily if you asked to stay signed in. Only publish things you trust under that address, or give this site a domain of its own.
- GitHub Pages can't send security headers. That's why the rule about code is written into the pages, and why the admin checks for itself that it isn't open inside another site.
- Somebody with bad manners could keep loading the site until the free database plan runs out for the month. The pages would stay up, but the admin and new messages would have to wait.

If you find a hole, please use the message form on the site and not a public issue.

## Licence

There's no licence, so please ask before you use the code or the words somewhere else. The typefaces are Red Hat Display, Text and Mono (SIL Open Font License) and Permanent Marker (Apache License 2.0).
