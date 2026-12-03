#!/usr/bin/env bash
# Shared helpers for the robot-control-theory verifiers.
SUBSYSTEM() { echo "$1/src/main/java/frc/robot/subsystems/shooter/ShooterSubsystem.java"; }
CONSTANTS() { echo "$1/src/main/java/frc/robot/subsystems/shooter/ShooterConstants.java"; }
# Prints a file's code on one line, without comment lines.
flat() { grep -Ev '^[[:space:]]*(//|\*|/\*)' "$1" | tr '\n' ' '; }
# Every .java file in the shooter folder (ShooterSubsystem, ShooterConstants, and any helper the
# student added, like the challenge's FlywheelPid), for the compile-and-call checks.
SHOOTER_FILES() { find "$1/src/main/java/frc/robot/subsystems/shooter" -maxdepth 1 -name '*.java' | sort; }
# Takes "final" off FLYWHEEL_KV and SHOOT_VELOCITY (in the check's copy only), so Java doesn't bake
# their values into ShooterSubsystem and the check can try other values.
UNFINAL_SED='/(double|float)[[:space:]]+(FLYWHEEL_KV|SHOOT_VELOCITY)[[:space:]]*=/ s/(^|[^A-Za-z0-9_])final[[:space:]]+/\1/g'
# A no-argument method and everything after it, on one line (for the presence fallbacks).
method_body() {
	code_without_comments "$1" | grep -Eo "void[[:space:]]+$2[[:space:]]*\([[:space:]]*\).*" | head -1
}
