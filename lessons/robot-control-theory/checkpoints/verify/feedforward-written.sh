#!/usr/bin/env bash
# Calls the student's feedforward() with chosen FLYWHEEL_KV and SHOOT_VELOCITY values and checks the
# duty cycle it sets (FLYWHEEL_KV x SHOOT_VELOCITY / 12), so any way of writing the math passes (a
# volts variable or not, a named 12-volt constant, a clamp, ...). See stubs/README.md.
set -euo pipefail
PROJECT="$1"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/_code.sh"
. "$HERE/_java-check.sh"
FILE="$(SUBSYSTEM "$PROJECT")"
[[ -f "$FILE" ]] || { echo "Can't find ShooterSubsystem.java."; exit 1; }
[[ -f "$(CONSTANTS "$PROJECT")" ]] || { echo "Can't find ShooterConstants.java."; exit 1; }

status=0
OWN_NAMES="ShooterConstants|ConstantsType|class ShooterSubsystem|FlywheelPid"
EDIT_SED="$UNFINAL_SED"
CHECK_ARGS="feedforward"
mapfile -t FILES < <(SHOOTER_FILES "$PROJECT")
java_check ShooterControlCheck "" "${FILES[@]}" || status=$?
[[ $status -ne 2 ]] && exit $status

# The code uses something the check can't run here. Fall back to looking for the pieces.
BODY="$(method_body "$FILE" feedforward)"
if ! grep -q 'FLYWHEEL_KV' <<<"$BODY" || ! grep -q 'SHOOT_VELOCITY' <<<"$BODY"; then
	echo "feedforward() should work out volts from CONSTANTS.FLYWHEEL_KV and CONSTANTS.SHOOT_VELOCITY."
	exit 1
fi
if ! grep -Eq 'setTargetDutyCycle[[:space:]]*\(' <<<"$BODY"; then
	echo "feedforward() should pass the power it worked out to flywheel_.setTargetDutyCycle(...)."
	exit 1
fi
echo "feedforward() is written."
