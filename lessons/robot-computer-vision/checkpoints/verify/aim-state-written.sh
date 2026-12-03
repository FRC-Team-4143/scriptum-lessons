#!/usr/bin/env bash
# Checks that the aim pieces are THERE. Whether they work is checked by running them:
# getAngleToGoal() by aim-angle-to-goal, isAimed() by aim-knows-when-aimed, the PID and the
# RobotContainer case by aim-converges and aim-no-overshoot. So nothing here judges how a piece
# is written, only that a name every correct answer uses is present.
set -euo pipefail
PROJECT="$1"
DIR="$PROJECT/src/main/java/frc/robot/subsystems/drive"
CONSTANTS="$DIR/DrivetrainConstants.java"
DRIVE="$DIR/DrivetrainSubsystem.java"
RC="$PROJECT/src/main/java/frc/robot/RobotContainer.java"
for f in "$CONSTANTS" "$DRIVE" "$RC"; do
	if [[ ! -f "$f" ]]; then
		echo "Can't find $(basename "$f")."
		exit 1
	fi
done
# A file's code on one line, without comments, so formatting doesn't matter.
code() { grep -Ev '^[[:space:]]*(//|\*|/\*)' "$1" | sed -E 's://.*$::' | tr '\n' ' '; }

if ! code "$CONSTANTS" | grep -Eq 'enum[[:space:]]+DriveStates[^}]*\bAIM\b'; then
	echo "Add an AIM state to the DriveStates enum in DrivetrainConstants.java (after ARCADE, with a comma between them)."
	exit 1
fi
# case AIM: or case AIM -> (either kind of switch).
if ! code "$DRIVE" | grep -Eq 'case[[:space:]]+(DriveStates\.)?AIM[[:space:]]*(:|->)'; then
	echo "In DrivetrainSubsystem.updateLogic(), add a case AIM: to the switch."
	exit 1
fi
# PIDController( also matches ProfiledPIDController(.
if ! code "$DRIVE" | grep -Eq 'PIDController[[:space:]]*\('; then
	echo "Create the aim PID with new PIDController(kP, kI, kD), using DrivetrainConstants.AIM_KP, AIM_KI and AIM_KD."
	exit 1
fi
# Tuning AIM_KP and AIM_KD is the rest of the lesson, so the PID has to be built from them.
if ! code "$DRIVE" | grep -Eq '\bAIM_KP\b' || ! code "$DRIVE" | grep -Eq '\bAIM_KD\b'; then
	echo "Build the PIDController from DrivetrainConstants.AIM_KP, AIM_KI and AIM_KD so tuning the constants changes it."
	exit 1
fi
# Headings wrap around. Either the PID does it (continuous input), or the PID is fed an error that
# is already wrapped (getAimErrorRadians() or MathUtil.angleModulus inside calculate(...)).
if ! code "$DRIVE" | grep -Eq 'enableContinuousInput[[:space:]]*\(' &&
	! code "$DRIVE" | grep -Eq '\.calculate[[:space:]]*\([^;]*(getAimErrorRadians|angleModulus)'; then
	echo "Headings wrap around (pi and -pi point the same way): call aim_pid_.enableContinuousInput(-Math.PI, Math.PI)."
	exit 1
fi
if ! code "$DRIVE" | grep -Eq '\.calculate[[:space:]]*\('; then
	echo "In the AIM case, ask the PID for a turn with aim_pid_.calculate(heading, angleToGoal)."
	exit 1
fi
# The aim must use the pose ESTIMATE. Running the code can't tell getTruePose() apart: while you
# drive, the estimate is within a few centimeters of the truth, so both give almost the same angle.
# So this stays a check that getTruePose() is NOT used in the two places the aim reads a pose
# (the subsystem itself defines getTruePose(), so the rest of the file may mention it).
if { code "$DRIVE" | grep -Eo 'getAngleToGoal[[:space:]]*\([[:space:]]*\)[[:space:]]*\{[^}]*\}' || true
	code "$DRIVE" | grep -Eo '\.calculate[[:space:]]*\([^;]*;' || true; } | grep -Eq 'getTruePose'; then
	echo "Aim from the pose ESTIMATE, getPose(). getTruePose() is only for checking: a real robot has no such thing."
	exit 1
fi
# Any form (case AIM:, case AIM ->, an if) is fine; aim-converges proves the button really aims.
if ! code "$RC" | grep -Eq '\bDriveStates[[:space:]]*\.[[:space:]]*AIM\b'; then
	echo "In RobotContainer.updateLogic(), add a case AIM: that asks the drivetrain for DriveStates.AIM (drive_.setWantedState(DriveStates.AIM);)."
	exit 1
fi
echo "The AIM state, its PID and the robot's AIM state are all there. Run it to check they work."
