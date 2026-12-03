import edu.wpi.first.wpilibj.XboxController;
import frc.robot.Constants;
import frc.robot.Robot;
import frc.robot.mechanisms.DifferentialDriveMech;
import java.lang.reflect.Field;

/**
 * Plays stick positions into the student's teleopPeriodic() and sets the distance before calling
 * autonomousPeriodic(), then reads what each sent to the drive. deadband.sh sets DEADBAND to 0.2 in a
 * copy of Constants.java, so a deadband that reads Constants.DEADBAND ignores 0.15, and one with 0.1
 * typed in doesn't.
 */
public class DeadbandCheck {
  static final double DEADBAND = 0.2;
  static Robot robot;

  public static void main(String[] args) {
    try {
      robot = new Robot();
    } catch (Throwable e) {
      fail("Your Robot crashed while starting up: " + e);
    }

    // Small pushes, inside the deadband: nothing moves.
    still("pushed forward just 0.15", 0.15, 0.0);
    still("pulled back just 0.15", -0.15, 0.0);
    still("pushed right just 0.15", 0.0, 0.15);
    still("pushed left just 0.15", 0.0, -0.15);
    still("pushed forward 0.15 and right 0.15", 0.15, 0.15);
    // Bigger pushes still drive. MathUtil.applyDeadband rescales what's left, so 0.5 may come out
    // anywhere from 0.375 to 0.5.
    drives("pushed forward 0.5", 0.5, 0.0);
    drives("pulled back 0.5", -0.5, 0.0);
    drives("pushed right 0.5", 0.0, 0.5);
    drives("pushed left 0.5", 0.0, -0.5);
    drives("pushed all the way forward", 1.0, 0.0);

    // Bang-bang: drive forward before 2 meters, not after.
    auto(0.5, true);
    auto(1.5, true);
    auto(2.5, false);
    auto(3.0, false);

    System.out.println(
        "Your deadband ignores small stick pushes, and your bang-bang drives to 2 meters and stops.");
  }

  /** Runs teleopPeriodic() with the left stick at forward / turn and returns {forward part, turn part}. */
  static double[] teleop(String stick, double forward, double turn) {
    // Pushing a real stick forward makes getLeftY() negative.
    XboxController.left_y = -forward;
    XboxController.left_x = turn;
    DifferentialDriveMech.left = Double.NaN;
    DifferentialDriveMech.right = Double.NaN;
    try {
      robot.teleopPeriodic();
    } catch (Throwable e) {
      fail("With the left stick " + stick + ", teleopPeriodic() crashed: " + e);
    }
    double left = DifferentialDriveMech.left;
    double right = DifferentialDriveMech.right;
    if (Double.isNaN(left) || Double.isNaN(right)) {
      fail("With the left stick " + stick + ", teleopPeriodic() never called drive_.setDutyCycles(...).");
    }
    return new double[] {(left + right) / 2.0, (left - right) / 2.0};
  }

  static String sent() {
    return "(left " + round(DifferentialDriveMech.left) + ", right " + round(DifferentialDriveMech.right) + ")";
  }

  static void still(String stick, double forward, double turn) {
    double[] got = teleop(stick, forward, turn);
    if (Math.abs(got[0]) < 1e-9 && Math.abs(got[1]) < 1e-9) {
      return;
    }
    String what = sent();
    String hint = "";
    // Does it ignore a really small push? Then the deadband is there, just not Constants.DEADBAND.
    double[] tiny = teleop("pushed 0.05", Math.signum(forward) * 0.05, Math.signum(turn) * 0.05);
    if (Math.abs(tiny[0]) < 1e-9 && Math.abs(tiny[1]) < 1e-9) {
      hint =
          " Your code ignores 0.05 but not 0.15. Verify sets DEADBAND to 0.2 for this test, so"
              + " compare with Constants.DEADBAND rather than typing the number.";
    }
    fail(
        "With the left stick "
            + stick
            + " (DEADBAND is 0.2 for this test), your robot still drove "
            + what
            + ". A stick value closer to 0 than Constants.DEADBAND should count as 0, on both"
            + " forward and turn."
            + hint);
  }

  static void drives(String stick, double forward, double turn) {
    double[] got = teleop(stick, forward, turn);
    double[] want = {forward, turn};
    for (int i = 0; i < 2; i++) {
      double v = want[i];
      double low = Math.min(v, Math.copySign((Math.abs(v) - DEADBAND) / (1.0 - DEADBAND), v));
      double high = Math.max(v, Math.copySign((Math.abs(v) - DEADBAND) / (1.0 - DEADBAND), v));
      if (v == 0.0) {
        low = 0.0;
        high = 0.0;
      }
      if (got[i] < low - 0.001 || got[i] > high + 0.001) {
        fail(
            "With the left stick "
                + stick
                + " (DEADBAND is 0.2 for this test), your robot sent "
                + sent()
                + ". A push bigger than the deadband should still drive: only set a stick to 0.0"
                + " when it's closer to 0 than Constants.DEADBAND, and check both forward and turn"
                + " (Math.abs works for both directions).");
      }
    }
  }

  static void auto(double meters, boolean should_drive) {
    setDistance(meters);
    DifferentialDriveMech.left = Double.NaN;
    DifferentialDriveMech.right = Double.NaN;
    try {
      robot.autonomousPeriodic();
    } catch (Throwable e) {
      fail("With the robot at " + meters + " m, autonomousPeriodic() crashed: " + e);
    }
    double left = DifferentialDriveMech.left;
    double right = DifferentialDriveMech.right;
    if (Double.isNaN(left) || Double.isNaN(right)) {
      fail("With the robot at " + meters + " m, autonomousPeriodic() never called drive_.setDutyCycles(...).");
    }
    if (should_drive && !(left > 0.0 && right > 0.0)) {
      fail(
          "With the robot at "
              + meters
              + " m, your robot sent "
              + sent()
              + ". It hasn't reached 2.0 m yet, so it should drive forward. Check the if on"
              + " distance_meters_.");
    }
    if (!should_drive && (left > 0.0 || right > 0.0)) {
      fail(
          "With the robot at "
              + meters
              + " m, your robot sent "
              + sent()
              + ". It's past 2.0 m, so it should stop. Check the if / else on distance_meters_.");
    }
  }

  /** Puts the robot at a distance: in distance_meters_, and in the wheel sensors in case the code reads those. */
  static void setDistance(double meters) {
    double radians = meters / Constants.WHEEL_RADIUS_METERS;
    DifferentialDriveMech.left_position_rad = radians;
    DifferentialDriveMech.right_position_rad = radians;
    try {
      Field field = Robot.class.getDeclaredField("distance_meters_");
      field.setAccessible(true);
      field.setDouble(robot, meters);
    } catch (NoSuchFieldException e) {
      // Renamed: the wheel sensors still say where it is.
    } catch (Throwable e) {
      fail("Verify couldn't set distance_meters_ in your Robot: " + e);
    }
  }

  static String round(double value) {
    return String.valueOf(Math.round(value * 1000.0) / 1000.0);
  }

  static void fail(String message) {
    System.out.println(message);
    System.exit(1);
  }
}
