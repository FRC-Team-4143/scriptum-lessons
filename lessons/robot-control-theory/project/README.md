# Control Theory

Your shooter's flywheel has to spin at exactly the right speed, shot after shot, even when
launching a game piece slows it down. Deciding **how much power to give a motor so it holds a
target** is the heart of control theory. In this lesson you will make the flywheel hold its speed
three different ways, watch how each one behaves, and then tune the best one.

Companion docs pages: [Control Theory](https://docs.marswars.org/docs/software/training/control-theory),
[Control Types](https://docs.marswars.org/docs/software/controls/system-control/control-types),
[Bang Bang](https://docs.marswars.org/docs/software/controls/system-control/bang-bang),
[Feed Forward](https://docs.marswars.org/docs/software/controls/system-control/feed-fwd) and
[PID](https://docs.marswars.org/docs/software/controls/system-control/pid)

> **New to an idea here?** Press the **Dozer** button in the top bar. His guides explain each idea this lesson uses, and **I'm so lost → Teach me, step by step** walks you through every job.

## Where the code lives

- `subsystems/shooter/ShooterConstants.java`: pick the style with `FLYWHEEL_CONTROL` and set the gains
  `FLYWHEEL_KV` and `FLYWHEEL_KP`.
- `subsystems/shooter/ShooterSubsystem.java`: `bangBang()` and `feedforward()` (you write these) and
  `runFlywheel()` (it picks the style).
- Everything from last lesson (the drivetrain and shooter subsystems and their buttons) is already
  finished. The shooter still reads its buttons directly; next lesson replaces that with a state machine,
  and makes the robot itself a state machine that the buttons ask for states.
- Last lesson the flywheel ran at a fixed power (`SHOOT_DUTY_CYCLE`). That has no idea how fast the
  wheel is actually spinning, so here the shooter gets a **target speed** (`SHOOT_VELOCITY`) and you
  decide how to reach and hold it. This is where velocity control and closed loop control begin.

## Session plan (about 3 hours)

A suggested pace that adds up to the 3 hour session. Take short breaks whenever the class needs one.

| Minutes | What to do |
| --- | --- |
| 20 | Read the big idea |
| 35 | Step 1: bang-bang |
| 30 | Steps 2-3: feedforward and finding kV |
| 40 | Step 4: add feedback and tune kP |
| 20 | Step 5: compare how each style recovers from a launch |
| 10 | Steps 6-7: final settings and Verify |
| 25 | Catch up on any step that took longer, or help a classmate |

Go slower on anything that is new.

## What you need to do

Everything in this lesson runs in the simulator, so nothing moves in real life. On the keyboard, hold
**U** to spin the flywheel (the right bumper on a controller) and tap **K** while holding **U** to
simulate a launched game piece (**A** on a controller). After every change, press **Restart** so your new
code and numbers load, then watch `Subsystem/Shooter/FlywheelVelocity` and `FlywheelError` in
AdvantageScope.

A **duty cycle** is a fraction of the battery: `1.0` is full power, `0.5` is half and `0.0` is off.

1. **Bang-bang.** Write `bangBang()` in `ShooterSubsystem.java`: duty cycle `1.0` while the flywheel is
   slower than `SHOOT_VELOCITY`, `0.0` otherwise. Run with `FLYWHEEL_CONTROL = BANG_BANG` (it starts that
   way).
2. **Feedforward.** Write `feedforward()`: volts = `FLYWHEEL_KV` x `SHOOT_VELOCITY` (both in rad/s),
   then divide by 12 for a duty cycle and pass it to `flywheel_.setTargetDutyCycle(...)`. `FLYWHEEL_KV`
   starts at `0.0`, so the flywheel won't spin with feedforward until step 3.
3. **Find `kV`.** Set `FLYWHEEL_CONTROL = FEEDFORWARD` and try `FLYWHEEL_KV` = `0.008`, `0.016`, `0.0187`
   (the unit is volts per rad/s). Keep the one that gets closest to 300. Tap **K** and watch the dip:
   feedforward never notices it.
4. **Add feedback.** Set `FLYWHEEL_CONTROL = PID`, keep your `kV`, and try `FLYWHEEL_KP` = `0.008`,
   `0.032`, `0.16`, `0.48`. Bigger kP recovers from the dip faster, but too big shoots past 300 and
   wobbles (on a real robot, it buzzes). Keep the one that recovers quickly without overshooting.
5. **Compare.** Run each style once (`BANG_BANG`, `FEEDFORWARD`, then `PID`), tap **K**, and compare
   how each one handles the dip.
6. **One clean run.** Set `PID` with your final kV and kP. Reach full speed in under about 2 s and
   recover within about 1 s after a launch (logged as `Subsystem/Shooter/SpinUpSeconds` and
   `RecoverySeconds`). Press **Restart**, enable, hold **U** the whole time, and tap **K** once when the
   flywheel is at speed.
7. **Verify.** Open the lesson chip and press **Verify**. It checks your latest run. If a time reads
   `0`, that part never happened: the flywheel never reached speed, or **K** wasn't tapped while holding
   **U**. Do the clean run again.

Stuck on a step? Open **Dozer**: he can explain the idea or walk you through it.
