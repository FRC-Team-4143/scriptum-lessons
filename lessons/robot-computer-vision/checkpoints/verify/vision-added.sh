#!/usr/bin/env bash
# Checks that the vision measurement is THERE: a call to addVisionMeasurement with three things, and
# the picture's timestamp read in the loop. Whether the measurements really help is checked by
# running it (estimate-accurate), so how you write the call (one line, or locals for the time and
# the standard deviations) doesn't matter.
set -euo pipefail
PROJECT="$1"
LOC="$PROJECT/src/main/java/frc/robot/subsystems/localization/LocalizationSubsystem.java"
if [[ ! -f "$LOC" ]]; then
	echo "Can't find LocalizationSubsystem.java."
	exit 1
fi
# The file's code on one line, without comments, so formatting doesn't matter.
CODE="$(grep -Ev '^[[:space:]]*(//|\*|/\*)' "$LOC" | sed -E 's://.*$::' | tr '\n' ' ')"

# Prints what is inside the brackets that open at the end of the first match of $2 in $1.
inside() {
	printf '%s' "$1" | awk -v re="$2" '{
		if (!match($0, re)) exit
		s = RSTART + RLENGTH - 1; o = substr($0, s, 1); c = (o == "(") ? ")" : "}"; d = 0
		for (i = s; i <= length($0); i++) {
			ch = substr($0, i, 1)
			if (ch == o) d++
			else if (ch == c && --d == 0) { print substr($0, s + 1, i - s - 1); exit }
		}
	}'
}
# The loop over the camera solutions (the whole file if it can't be found).
LOOP="$(inside "$CODE" 'for[[:space:]]*[(][^)]*:[[:space:]]*solutions[[:space:]]*[)][[:space:]]*[{]')"
[[ -n "$LOOP" ]] || LOOP="$CODE"

if ! printf '%s' "$LOOP" | grep -Eq 'addVisionMeasurement[[:space:]]*\('; then
	echo "In LocalizationSubsystem.updateLogic(), call pose_estimator_.addVisionMeasurement(...) for each tag solution (inside the for loop)."
	exit 1
fi
ARGS="$(inside "$LOOP" 'addVisionMeasurement[[:space:]]*[(]')"
# Count the commas between the arguments (not the ones inside VecBuilder.fill(...) and the like).
COMMAS="$(printf '%s' "$ARGS" | awk '{ d = 0; n = 0
	for (i = 1; i <= length($0); i++) { ch = substr($0, i, 1)
		if (ch == "(") d++; else if (ch == ")") d--; else if (ch == "," && d == 0) n++ }
	print n }')"
if [[ "${COMMAS:-0}" -lt 2 ]]; then
	echo "addVisionMeasurement(...) needs three things: the pose the camera saw, the time the picture was taken, and the standard deviations (VecBuilder.fill(x meters, y meters, heading radians))."
	exit 1
fi
if ! printf '%s' "$LOOP" | grep -Eq '\.[[:space:]]*timestamp\b'; then
	echo "Pass the time the PICTURE was taken, solution.timestamp.getSeconds(), as the second argument (not the time now): the camera's picture is a little old."
	exit 1
fi
echo "The camera measurements go into the pose estimator."
