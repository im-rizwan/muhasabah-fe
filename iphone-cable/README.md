# Screen time on one's own iPhone, by cable

Apple lets a member of a paid team try Screen Time on an iPhone that hangs on their Mac, before it approves
anything. This makes that test app: the app as it is, with Screen time switched on, under names of its own, so
that it stands beside the one from TestFlight. For one person's phone only. Never for TestFlight or a store.

- `switch-on.py` changes four places in a fresh checkout: the names, the app group and the two switches. Nothing
  of that is committed, and the branch `trial-screen-time` is never merged.
- `pack.sh` puts the finished app and its four parts into a small Xcode project, which only signs them.
- `put-in.sh` runs inside Xcode, once for the app and once for each part.
- `project.py` writes that Xcode project.

The names: `com.muhasabah.screentime`, with `.pausepage`, `.pausebuttons`, `.pausemonitor` and `.pausereport`
after it, and the group `group.com.muhasabah.screentime`. The requests to Apple (docs/PAUSE_APPLE.md) are for
`com.muhasabah.app` and don't change.
