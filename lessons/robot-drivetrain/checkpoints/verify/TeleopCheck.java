import edu.wpi.first.wpilibj.XboxController;
import frc.robot.Robot;
import frc.robot.mechanisms.DifferentialDriveMech;

/**
 * Plays stick positions into the student's teleopPeriodic() and reads what it sent to the drive.
 * Only centered and full-stick positions, because the optional challenge squares the sticks and a
 * squared 0 or 1 is still 0 or 1, so a finished challenge passes this too.
 */
public class TeleopCheck {
  static Robot robot;

  public static void main(String[] args) {
    try {
      robot = new Robot();
    } catch (Throwable e) {
      fail("Your Robot crashed while starting up: " + e);
    }
    expect("the stick centered", 0.0, 0.0, 0.0, 0.0);
    expect("the left stick pushed all the way forward (W)", 1.0, 0.0, 1.0, 1.0);
    expect("the left stick pulled all the way back (S)", -1.0, 0.0, -1.0, -1.0);
    expect("the left stick pushed all the way right (D)", 0.0, 1.0, 1.0, -1.0);
    expect("the left stick pushed all the way left (A)", 0.0, -1.0, -1.0, 1.0);
    System.out.println("Your arcade drive works: forward, backward and turning in place.");
  }

  static void expect(String stick, double forward, double turn, double left, double right) {
    // Pushing a real stick forward makes getLeftY() negative.
    XboxController.left_y = -forward;
    XboxController.left_x = turn;
    DifferentialDriveMech.left = Double.NaN;
    DifferentialDriveMech.right = Double.NaN;
    try {
      robot.teleopPeriodic();
    } catch (Throwable e) {
      fail("With " + stick + ", teleopPeriodic() crashed: " + e);
    }
    double got_left = DifferentialDriveMech.left;
    double got_right = DifferentialDriveMech.right;
    if (Double.isNaN(got_left) || Double.isNaN(got_right)) {
      fail("With " + stick + ", teleopPeriodic() never called drive_.setDutyCycles(...).");
    }
    if (Math.abs(got_left - left) > 0.001 || Math.abs(got_right - right) > 0.001) {
      String hint;
      if (turn == 0.0
          && Math.abs(got_left + left) < 0.001
          && Math.abs(got_right + right) < 0.001) {
        hint =
            " That's backwards. Pushing the stick forward makes getLeftY() negative, so forward"
                + " needs a minus sign.";
      } else if (turn == 0.0) {
        hint =
            " In arcade drive both sides use forward, from the left stick Y: one side gets"
                + " forward + turn, the other forward - turn.";
      } else {
        hint =
            " Turning comes from the left stick X: one side gets forward + turn, the other"
                + " forward - turn. If it turns the wrong way, check your signs.";
      }
      fail(
          "With "
              + stick
              + " your robot sent left "
              + round(got_left)
              + ", right "
              + round(got_right)
              + ". It should send left "
              + round(left)
              + ", right "
              + round(right)
              + "."
              + hint);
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
