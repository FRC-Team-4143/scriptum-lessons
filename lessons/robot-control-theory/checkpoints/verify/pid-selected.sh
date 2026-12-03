#!/usr/bin/env bash
# Makes the student's ShooterConstants and reads the real FLYWHEEL_CONTROL, FLYWHEEL_KV and
# FLYWHEEL_KP values, so 0.0187, 12.0 / 642 and named constants all count by their value.
set -euo pipefail
PROJECT="$1"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/_code.sh"
. "$HERE/_java-check.sh"
FILE="$(CONSTANTS "$PROJECT")"
[[ -f "$FILE" ]] || { echo "Can't find ShooterConstants.java."; exit 1; }

status=0
OWN_NAMES="ShooterConstants"
java_check PidSelectedCheck "" "$FILE" || status=$?
[[ $status -ne 2 ]] && exit $status

# The code uses something the check can't run here. Fall back to reading plain numbers.
CODE="$(code_without_comments "$FILE")"
if ! grep -Eq 'FLYWHEEL_CONTROL[[:space:]]*=[[:space:]]*FlywheelControl\.PID' <<<"$CODE"; then
	echo "Finish with FLYWHEEL_CONTROL = FlywheelControl.PID."
	exit 1
fi
if ! grep -Eq 'FLYWHEEL_KV[[:space:]]*=' <<<"$CODE" || ! grep -Eq 'FLYWHEEL_KP[[:space:]]*=' <<<"$CODE"; then
	echo "Keep FLYWHEEL_KV and FLYWHEEL_KP in ShooterConstants."
	exit 1
fi
echo "PID is selected."
