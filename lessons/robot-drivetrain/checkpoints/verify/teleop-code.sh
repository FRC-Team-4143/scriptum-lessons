#!/usr/bin/env bash
# Compiles the student's Robot.java against the small stand-ins in challenge-stubs/, then plays stick
# positions into teleopPeriodic() (TeleopCheck.java) and checks what it sent to the drive. Any way of
# writing arcade drive that drives the same passes.
set -euo pipefail
PROJECT="$1"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/_java-check.sh"
FILE="$PROJECT/src/main/java/frc/robot/Robot.java"
if [[ ! -f "$FILE" ]]; then
	echo "Can't find src/main/java/frc/robot/Robot.java."
	exit 1
fi
CODE="$(code_without_comments "$FILE")"

status=0
OWN_NAMES="class Robot"
STUBS_DIR=challenge-stubs
RESULT="$(java_check TeleopCheck "" "$FILE")" || status=$?
if [[ $status -eq 1 ]]; then
	echo "$RESULT"
	exit 1
fi
if [[ $status -eq 2 ]]; then
	# The code uses something the check can't run here. Fall back to looking for the pieces.
	if ! grep -q 'getLeftY' <<<"$CODE" || ! grep -q 'getLeftX' <<<"$CODE"; then
		echo "Arcade drive reads forward from controller_.getLeftY() and turn from controller_.getLeftX()."
		exit 1
	fi
	if ! grep -Eq 'setDutyCycles[[:space:]]*\(' <<<"$CODE"; then
		echo "Finish with drive_.setDutyCycles(left_speed, right_speed);"
		exit 1
	fi
	RESULT="Your arcade drive is in place."
fi

# This lesson teaches variables, so the drive code should declare some of its own.
if [[ "$(grep -Eo '\bdouble[[:space:]]+[A-Za-z_][A-Za-z0-9_]*[[:space:]]*=' <<<"$CODE" | wc -l | tr -d ' ')" -lt 2 ]]; then
	echo "Your robot drives right. Now practice variables: declare your own double variables in teleopPeriodic(), for example forward and turn."
	exit 1
fi
echo "$RESULT"
