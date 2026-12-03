Small stand-ins for MWLib, Phoenix 6 and WPILib, just big enough to compile a student's
ShooterSubsystem.java and ShooterConstants.java and run them without a robot. Copied from
robot-subsystems' stubs, plus a Timer, the TalonFX gain slots, this lesson's OI, and a velocity the
check can set on any mechanism. The bang-bang and feedforward checks call the student's methods at
chosen speeds and read the duty cycle they set, so any way of writing them that behaves the same
passes.
