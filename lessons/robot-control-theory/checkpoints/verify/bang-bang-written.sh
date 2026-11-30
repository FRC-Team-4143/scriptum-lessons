#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/_code.sh"
FILE="$(SUBSYSTEM "$1")"
[[ -f "$FILE" ]] || { echo "Can't find ShooterSubsystem.java."; exit 1; }
BODY="$(flat "$FILE" | grep -o 'private void bangBang()[^{]*{.*private void feedforward()' || true)"
if ! grep -Eq 'if[[:space:]]*\(' <<<"$BODY" || ! grep -q 'SHOOT_VELOCITY' <<<"$BODY"; then
	echo "bangBang() should compare flywheel_.getCurrentVelocity() with CONSTANTS.SHOOT_VELOCITY in an if / else."
	exit 1
fi
if ! grep -Eq 'setTargetDutyCycle\(1\.0\)' <<<"$BODY"; then
	echo "When the flywheel is too slow, bangBang() should call flywheel_.setTargetDutyCycle(1.0)."
	exit 1
fi
if ! grep -Eq 'setTargetDutyCycle\(0\.0\)' <<<"$BODY"; then
	echo "Otherwise bangBang() should call flywheel_.setTargetDutyCycle(0.0)."
	exit 1
fi
# Which way does the if point? Full power (1.0) has to go with "too slow".
COND="$(grep -Eo 'if[[:space:]]*\([^{]*\{' <<<"$BODY" | head -1 || true)"
OP="$(grep -Eo '[<>]=?' <<<"$COND" | head -1 || true)"
if [[ -n "$OP" ]] && grep -q 'SHOOT_VELOCITY' <<<"$COND"; then
	LEFT="${COND%%"$OP"*}"
	slow=0
	if grep -q 'SHOOT_VELOCITY' <<<"$LEFT"; then [[ "$OP" == ">"* ]] && slow=1; else [[ "$OP" == "<"* ]] && slow=1; fi
	FIRST="$(grep -Eo 'setTargetDutyCycle\([01]\.0\)' <<<"${BODY#*"$COND"}" | head -1 || true)"
	want="setTargetDutyCycle(0.0)"; [[ $slow == 1 ]] && want="setTargetDutyCycle(1.0)"
	if [[ "$FIRST" != "$want" ]]; then
		echo "bangBang() gives full power when the flywheel is already fast enough. Check which way your < or > points: 1.0 goes with \"slower than SHOOT_VELOCITY\"."
		exit 1
	fi
fi
echo "bangBang() is written."
