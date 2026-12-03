package lesson;

import com.marswars.logging.MwLog;
import edu.wpi.first.networktables.NetworkTableEntry;
import edu.wpi.first.networktables.NetworkTableInstance;
import frc.robot.OI;
import frc.robot.subsystems.drive.DrivetrainSubsystem;

/**
 * Provided for you, no need to edit. While the aim button is held it watches how the simulated
 * robot's REAL heading error (Drive/TrueAimErrorRad) behaves and publishes what the aim
 * checkpoints need under "Check/Aim/":
 *
 * <ul>
 *   <li>Settled: 1 once the robot got within 0.035 rad (about 2 degrees) of the goal and stayed
 *       there for half a second, within a few seconds of the button going down.
 *   <li>OvershootRad: the farthest the robot swung PAST the goal, in radians (-1 until the aim
 *       button has been used).
 *   <li>IsAimed: whether YOUR isAimed() answers correctly, however you wrote it. 1 once it said
 *       false while the robot was clearly off the goal or turning, and true while it was clearly
 *       on the goal and still. -1 if it ever said true while clearly off or turning, -2 if it kept
 *       saying false while clearly aimed. 0 until both have been seen.
 * </ul>
 */
public final class AimChecks {
  private static final String PREFIX = "/AdvantageKit/RealOutputs/";
  private static final double LOOP_SECONDS = 0.02;
  private static final double CLOSE_ENOUGH_RAD = 0.035; // about 2 degrees
  private static final double STAY_SECONDS = 0.5;
  private static final double MUST_SETTLE_WITHIN_SECONDS = 4.0;
  // An aim that starts nearly aimed proves nothing.
  private static final double MIN_START_ERROR_RAD = 0.26; // about 15 degrees

  private final NetworkTableEntry error =
      NetworkTableInstance.getDefault().getEntry(PREFIX + "Drive/TrueAimErrorRad");

  private final NetworkTableEntry angular_speed =
      NetworkTableInstance.getDefault().getEntry(PREFIX + "Drive/AngularSpeed");

  // isAimed() should use AIM_TOLERANCE_RAD (0.035) and 0.15 rad/s. These margins sit well
  // outside both, so timing and rounding can't fail a correct answer.
  private static final double CLEARLY_OFF_RAD = 0.07;
  private static final double CLEARLY_TURNING_RAD_PER_S = 0.5;
  private static final double CLEARLY_ON_RAD = 0.0175;
  private static final double CLEARLY_STILL_RAD_PER_S = 0.05;
  private static final double AIMED_PROOF_SECONDS = 0.25;
  private static final double WRONG_FALSE_SECONDS = 1.0;

  private boolean saidFalseWhenOff = false;
  private boolean saidTrueWhenOn = false;
  private boolean wronglyTrue = false;
  private boolean wronglyFalse = false;
  private double trueOnSeconds = 0.0;
  private double falseOnSeconds = 0.0;

  private boolean wasHeld = false;
  private double startSign = 0.0;
  private boolean bigStart = false;
  private double heldSeconds = 0.0;
  private double closeSeconds = 0.0;
  private boolean settled = false;
  private double overshoot = -1.0;

  /** Call once per loop, after your code has logged its values. */
  public void update() {
    boolean held = OI.getAimButton().getAsBoolean();
    if (error.exists()) {
      double radians = error.getDouble(0.0);
      if (held && !wasHeld) {
        startSign = Math.signum(radians);
        bigStart = Math.abs(radians) >= MIN_START_ERROR_RAD;
        heldSeconds = 0.0;
        closeSeconds = 0.0;
        overshoot = Math.max(overshoot, 0.0);
      }
      if (held) {
        heldSeconds += LOOP_SECONDS;
        // Past the goal means the error changed sign since the button went down.
        overshoot = Math.max(overshoot, -startSign * radians);
        closeSeconds = Math.abs(radians) < CLOSE_ENOUGH_RAD ? closeSeconds + LOOP_SECONDS : 0.0;
        if (bigStart && closeSeconds >= STAY_SECONDS && heldSeconds <= MUST_SETTLE_WITHIN_SECONDS) {
          settled = true;
        }
      }
    }
    wasHeld = held;
    checkIsAimed();
    MwLog.log("Check/Aim/Settled", settled ? 1.0 : 0.0);
    MwLog.log("Check/Aim/OvershootRad", overshoot);
  }

  /** Compares isAimed() with the heading error and turn rate it should be reading. */
  private void checkIsAimed() {
    if (angular_speed.exists()) {
      DrivetrainSubsystem drive = DrivetrainSubsystem.getInstance();
      double error = Math.abs(drive.getAimErrorRadians());
      double turning = Math.abs(angular_speed.getDouble(0.0));
      boolean aimed = drive.isAimed();
      if (error > CLEARLY_OFF_RAD || turning > CLEARLY_TURNING_RAD_PER_S) {
        if (aimed) wronglyTrue = true;
        else saidFalseWhenOff = true;
      }
      boolean clearlyOn = error < CLEARLY_ON_RAD && turning < CLEARLY_STILL_RAD_PER_S;
      trueOnSeconds = clearlyOn && aimed ? trueOnSeconds + LOOP_SECONDS : 0.0;
      falseOnSeconds = clearlyOn && !aimed ? falseOnSeconds + LOOP_SECONDS : 0.0;
      if (trueOnSeconds >= AIMED_PROOF_SECONDS) saidTrueWhenOn = true;
      if (falseOnSeconds >= WRONG_FALSE_SECONDS) wronglyFalse = true;
    }
    double result;
    if (wronglyTrue) result = -1.0;
    else if (wronglyFalse) result = -2.0;
    else if (saidFalseWhenOff && saidTrueWhenOn) result = 1.0;
    else result = 0.0;
    MwLog.log("Check/Aim/IsAimed", result);
  }
}
