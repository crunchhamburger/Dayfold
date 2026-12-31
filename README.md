# Dayfold

A visual day planner that fits tasks around existing commitments. Drag a task onto the clock, or tell Dayfold how much time and energy you have and let it suggest one thing to do next.

![Dayfold shows the sample day, available focus time, meetings and unscheduled tasks](docs/images/dayfold.png)

[Quick start](#quick-start) · [Task picker](#task-picker) · [Scheduling](#scheduling) · [Tests](#tests)

## Quick start

Use Node.js 22 or later. There are no dependencies to install.

```sh
git clone https://github.com/crunchhamburger/Dayfold.git
cd Dayfold
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173). The sample day starts at 8 am. Changes stay in memory and disappear on refresh. You can explore the planner without connecting a calendar or creating an account.

## Task picker

Choose **Low**, select **45m** and click **Find a task**. Dayfold suggests a 20-minute reading block. It also flags the 30-minute task due at 11 am that falls outside the low-energy limit. Select **Add block** to schedule the suggestion, or **Not now** to leave the day unchanged.

![The task picker previews a reading block and flags an upcoming deadline](docs/images/task-picker.png)

The [selector](planner/public/dayfold/reviewed/pickFocus.js) ranks eligible tasks by priority and deadline. To break ties, it favors shorter tasks on low or steady energy and longer ones on high. The [calendar logic](planner/public/dayfold/focus-options.js) checks the available time before offering a block.

## Scheduling

- Drag a task to a time on the [dial](planner/public/js/gravity-dial.js). If that slot is busy, the [slot finder](planner/public/js/gravity-slot.js) looks for the closest available opening.
- Select **Plan day** to compare three schedules before saving one.
- Use **Timeline** to inspect the result and **Undo** to reverse a change.

This repo contains the browser edition of Dayfold’s Gravity Desk. It uses the same task selector as the Mac app. The native app, calendar sync and [Orchestrator](https://github.com/crunchhamburger/Orchestrator) integration are separate.

## Tests

```sh
npm test
```

The [task picker tests](tests/focus-pick.test.mjs) cover 28 fixed examples and 1,208 independently generated inputs. The [scheduler tests](tests/gravity.test.mjs) compare the slot finder against an independent search across 20,000 schedules and check conflicts, deadlines and undo.

Run `node tools/check-coverage.mjs` to try [eight deliberate changes](tools/check-coverage.mjs) in memory. One changes how a deadline of zero is compared. It passes the 28 fixed examples but changes 80 decisions in the larger set. The original passes both.

[Font licenses](planner/public/vendor/gravity)
