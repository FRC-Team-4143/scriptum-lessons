#!/usr/bin/env bash
# Compiles the student's OI.java (and the Constants.java it might read) against the stand-ins in
# stubs/, then OiCheck.java moves the stand-in controller's left stick and checks what OI.getForward()
# and OI.getTurn() return. Any way of writing them that behaves the same passes.
set -euo pipefail
PROJECT="$1"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/_java-check.sh"
DIR="$PROJECT/src/main/java/frc/robot"

for f in OI.java Robot.java; do
	if [[ ! -f "$DIR/$f" ]]; then
		echo "Can't find $f in src/main/java/frc/robot."
		exit 1
	fi
done

OI_CODE="$(code_without_comments "$DIR/OI.java")"
for method in getForward getTurn; do
	if ! grep -Eq "(public[[:space:]]+static|static[[:space:]]+public)[[:space:]]+(final[[:space:]]+)?double[[:space:]]+$method[[:space:]]*\\(" <<<"$OI_CODE"; then
		echo "OI needs a method: public static double $method()"
		exit 1
	fi
done

status=0
OWN_NAMES="class (OI|Constants)"
FILES=("$DIR/OI.java")
[[ -f "$DIR/Constants.java" ]] && FILES+=("$DIR/Constants.java")
RESULT="$(java_check OiCheck "" "${FILES[@]}")" || status=$?
if [[ $status -eq 1 ]]; then
	echo "$RESULT"
	exit 1
fi
if [[ $status -eq 2 ]]; then
	# The code uses something the check can't run here. Fall back to looking for the pieces.
	if ! grep -q 'getLeftY' <<<"$OI_CODE" || ! grep -q 'getLeftX' <<<"$OI_CODE"; then
		echo "OI's methods should read the controller: getForward() from getLeftY(), getTurn() from getLeftX()."
		exit 1
	fi
	RESULT="OI owns the controller and Robot uses it."
fi

ROBOT_CODE="$(code_without_comments "$DIR/Robot.java")"
if grep -q 'XboxController' <<<"$ROBOT_CODE"; then
	echo "Robot.java still uses XboxController. Read the controls through OI instead."
	exit 1
fi
if ! grep -Eq '\bOI[[:space:]]*\.[[:space:]]*getForward[[:space:]]*\(' <<<"$ROBOT_CODE" || ! grep -Eq '\bOI[[:space:]]*\.[[:space:]]*getTurn[[:space:]]*\(' <<<"$ROBOT_CODE"; then
	echo "Robot.java should use OI.getForward() and OI.getTurn()."
	exit 1
fi
echo "$RESULT"
