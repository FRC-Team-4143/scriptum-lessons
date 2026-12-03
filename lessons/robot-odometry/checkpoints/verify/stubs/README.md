Small stand-ins for Phoenix 6 and WPILib, just big enough to compile a student's OI.java (and the
Constants.java it might read) without a robot. oi-class.sh (OiCheck.java) sets the stand-in
controller's sticks and calls OI.getForward() and OI.getTurn(), so any way of writing them that
behaves the same passes. A copy of robot-drivetrain's challenge-stubs plus robot-subsystems' Phoenix stubs.
