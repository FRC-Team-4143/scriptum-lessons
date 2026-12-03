#!/usr/bin/env bash
# Calls the student's bangBang() with the flywheel below and above the target speed and checks the
# duty cycle it sets, so any way of writing it that behaves right passes (if / else, a ternary, a
# helper method, 1 or 1.0, ...). See stubs/README.md.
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
CHECK_ARGS="bang-bang"
mapfile -t FILES < <(SHOOTER_FILES "$PROJECT")
java_check ShooterControlCheck "" "${FILES[@]}" || status=$?
[[ $status -ne 2 ]] && exit $status

# The code uses something the check can't run here. Fall back to looking for the pieces.
BODY="$(method_body "$FILE" bangBang)"
if ! grep -q 'SHOOT_VELOCITY' <<<"$BODY" || ! grep -q 'getCurrentVelocity' <<<"$BODY"; then
	echo "bangBang() should compare flywheel_.getCurrentVelocity() with CONSTANTS.SHOOT_VELOCITY."
	exit 1
fi
if ! grep -Eq 'setTargetDutyCycle[[:space:]]*\(' <<<"$BODY"; then
	echo "bangBang() should set the flywheel's power with flywheel_.setTargetDutyCycle(...)."
	exit 1
fi
echo "bangBang() is written."
