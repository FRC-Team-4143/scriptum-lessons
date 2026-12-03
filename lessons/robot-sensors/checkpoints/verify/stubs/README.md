Small stand-ins for MWLib, Phoenix 6, AdvantageKit and WPILib, just big enough to compile a student's
Robot.java and Constants.java and run them without a robot. deadband.sh (DeadbandCheck.java) plays
stick positions into teleopPeriodic() and sets the distance before calling autonomousPeriodic(), then
reads what was sent to the drive, so any way of writing the deadband and bang-bang that behaves the
same passes. A copy of robot-drivetrain's challenge-stubs plus robot-subsystems' Phoenix stubs.
