#!/usr/bin/env bash
set -euo pipefail
PROJECT="$1"
DIR="$PROJECT/src/main/java/frc/robot"
OI="$DIR/OI.java"
RC="$DIR/RobotContainer.java"
for f in "$OI" "$RC"; do
	if [[ ! -f "$f" ]]; then
		echo "Can't find $(basename "$f")."
		exit 1
	fi
done
code() { grep -Ev '^[[:space:]]*(//|\*|/\*)' "$1" | sed -E 's://.*$::' | tr '\n' ' '; }
# These checks only look for the pieces each robot state and binding needs, not for one way of
# writing them. Whether they work is proven by the spin-up-first and recovers-from-launch
# checkpoints, which watch the shooter in the simulator.

# RobotContainer.updateLogic(): a switch on the robot state that asks the subsystems for states.
if ! code "$RC" | grep -Eq 'switch[[:space:]]*\([^)]*(getSystemState\(|system_state_)'; then
	echo "In RobotContainer.updateLogic(): write a switch (system_state_) with a case for each robot state."
	exit 1
fi
for state in IDLE DRIVE SHOOT; do
	if ! code "$RC" | grep -Eq "case[[:space:]]+([A-Za-z_.]+[[:space:]]*,[[:space:]]*)*(RobotStates\.)?$state\b"; then
		echo "RobotContainer's switch needs a case $state."
		exit 1
	fi
done
if ! code "$RC" | grep -Eq 'setWantedState\([[:space:]]*ShooterStates\.SHOOT[[:space:]]*\)'; then
	echo "In the SHOOT case: shooter_.setWantedState(ShooterStates.SHOOT);"
	exit 1
fi
if ! code "$RC" | grep -Eq 'setWantedState\([[:space:]]*DriveStates\.ARCADE[[:space:]]*\)'; then
	echo "In the DRIVE and SHOOT cases: drive_.setWantedState(DriveStates.ARCADE);"
	exit 1
fi

if code "$RC" | grep -q 'getTestShootButton'; then
	echo "In RobotContainer.updateLogic(): delete the temporary line that uses OI.getTestShootButton()."
	exit 1
fi

# OI: hold the right bumper for SHOOT, let go for DRIVE; A simulates a launch. Any way of binding
# them counts (whileTrue + startEnd, onTrue + onFalse, InstantCommand, ...).
oi="$(code "$OI")"
if ! grep -Eq '\brightBumper[[:space:]]*\(' <<<"$oi"; then
	echo "In OI.configureBindings(): bind the right bumper (driver_controller_.rightBumper()) so the robot wants SHOOT while it is held."
	exit 1
fi
for state in SHOOT DRIVE; do
	if ! grep -Eq "setWantedState[[:space:]]*\([[:space:]]*RobotStates\.$state[[:space:]]*\)" <<<"$oi"; then
		if [[ $state == SHOOT ]]; then
			echo "In OI.configureBindings(): the right bumper should ask the robot for SHOOT while it is held: robot.setWantedState(RobotStates.SHOOT)."
		else
			echo "In OI.configureBindings(): when the right bumper is let go, ask the robot for DRIVE again: robot.setWantedState(RobotStates.DRIVE)."
		fi
		exit 1
	fi
done
if ! grep -Eq '\ba[[:space:]]*\([[:space:]]*\)' <<<"$oi" || ! grep -q 'simulateBallLaunch' <<<"$oi"; then
	echo "In OI.configureBindings(): bind the A button (driver_controller_.a()) to a command that calls ShooterSubsystem.getInstance().simulateBallLaunch()."
	exit 1
fi
echo "The robot asks the subsystems for their states, and the buttons ask the robot."
