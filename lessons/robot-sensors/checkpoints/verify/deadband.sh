#!/usr/bin/env bash
# Compiles the student's Robot.java and Constants.java against the stand-ins in stubs/, then
# DeadbandCheck.java plays stick positions into teleopPeriodic() and sets the distance before calling
# autonomousPeriodic(), and checks what each sent to the drive. Any way of writing the deadband
# (if, MathUtil.applyDeadband, a ternary, < or <=) and the bang-bang that behaves the same passes.
set -euo pipefail
PROJECT="$1"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/_java-check.sh"
FILE="$PROJECT/src/main/java/frc/robot/Robot.java"
if [[ ! -f "$FILE" ]]; then
	echo "Can't find Robot.java."
	exit 1
fi
CONSTANTS="$PROJECT/src/main/java/frc/robot/Constants.java"
if [[ ! -f "$CONSTANTS" ]]; then
	echo "Can't find Constants.java."
	exit 1
fi
CODE="$(code_without_comments "$FILE")"
CONSTANTS_CODE="$(code_without_comments "$CONSTANTS")"
if ! grep -Eq '\bdouble[[:space:]]+DEADBAND[[:space:]]*=' <<<"$CONSTANTS_CODE"; then
	echo "Add the constant to Constants.java: public static final double DEADBAND = 0.1;"
	exit 1
fi
if ! grep -Eq '\bDEADBAND\b' <<<"$CODE"; then
	echo "Use Constants.DEADBAND in teleopPeriodic(), on both forward and turn."
	exit 1
fi

# A copy of Constants.java with DEADBAND set to 0.2, so the check can tell Constants.DEADBAND from a
# typed-in 0.1.
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/src/main/java/frc/robot"
sed -E 's/(\bDEADBAND[[:space:]]*=)[^;]*;/\1 0.2;/' "$CONSTANTS" >"$WORK/src/main/java/frc/robot/Constants.java"

status=0
OWN_NAMES="class (Robot|Constants)"
java_check DeadbandCheck "" "$FILE" "$WORK/src/main/java/frc/robot/Constants.java" || status=$?
[[ $status -ne 2 ]] && exit $status

# The code uses something the check can't run here. Fall back to looking for the pieces.
if ! grep -q 'distance_meters_' <<<"$(sed -n '/autonomousPeriodic/,$p' <<<"$CODE")"; then
	echo "In autonomousPeriodic() use distance_meters_ to drive forward until 2.0 meters, then stop."
	exit 1
fi
echo "The DEADBAND constant is in Constants.java, and Robot.java uses it and distance_meters_."
