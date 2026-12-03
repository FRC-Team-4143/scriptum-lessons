import edu.wpi.first.wpilibj.XboxController;
import frc.robot.OI;

/** Sets the stand-in controller's left stick and checks what OI.getForward() and OI.getTurn() say. */
public class OiCheck {
  public static void main(String[] args) {
    // Pushing a real stick forward makes getLeftY() negative, so forward is minus the stick Y.
    expect("centered", 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
    expect("pushed all the way forward (W)", 0.0, -1.0, 1.0, 1.0, 0.0, 0.0);
    expect("pulled all the way back (S)", 0.0, 1.0, -1.0, -1.0, 0.0, 0.0);
    expect("pushed all the way right (D)", 1.0, 0.0, 0.0, 0.0, 1.0, 1.0);
    expect("pushed all the way left (A)", -1.0, 0.0, 0.0, 0.0, -1.0, -1.0);
    // Halfway: MathUtil.applyDeadband rescales, so 0.5 comes out a bit smaller. Anything from 0.35
    // (a deadband up to 0.2) to 0.5 is fine.
    expect("pushed halfway forward", 0.0, -0.5, 0.35, 0.5, 0.0, 0.0);
    expect("pushed halfway right", 0.5, 0.0, 0.0, 0.0, 0.35, 0.5);
    expect("pushed forward and right together", 0.5, -0.5, 0.35, 0.5, 0.35, 0.5);
    // Barely touched: the deadband makes it 0.
    expect("barely pushed forward (0.05)", 0.0, -0.05, 0.0, 0.0, 0.0, 0.0);
    expect("barely pulled back (0.05)", 0.0, 0.05, 0.0, 0.0, 0.0, 0.0);
    expect("barely pushed right (0.05)", 0.05, 0.0, 0.0, 0.0, 0.0, 0.0);
    expect("barely pushed left (0.05)", -0.05, 0.0, 0.0, 0.0, 0.0, 0.0);
    System.out.println("OI owns the controller and Robot uses it.");
  }

  static void expect(
      String stick, double x, double y, double fwd_low, double fwd_high, double turn_low, double turn_high) {
    XboxController.left_x = x;
    XboxController.left_y = y;
    double forward = 0.0;
    double turn = 0.0;
    try {
      forward = OI.getForward();
      turn = OI.getTurn();
    } catch (Throwable e) {
      fail("OI crashed when the stick was read: " + e);
    }
    check("getForward()", stick, forward, fwd_low, fwd_high, "the left stick Y with a minus sign");
    check("getTurn()", stick, turn, turn_low, turn_high, "the left stick X");
  }

  static void check(String method, String stick, double got, double low, double high, String source) {
    if (got >= low - 0.001 && got <= high + 0.001) {
      return;
    }
    String hint;
    if (low == 0.0 && high == 0.0 && Math.abs(got) > 0.001 && Math.abs(got) < 0.1) {
      hint = " A tiny push like that should give 0: use a deadband, MathUtil.applyDeadband(value, 0.1).";
    } else {
      hint = " " + method + " should return " + source + ", through a deadband.";
    }
    String expected =
        low == high ? String.valueOf(low) : "between " + low + " and " + high;
    fail(
        "With the left stick "
            + stick
            + ", OI."
            + method
            + " returned "
            + Math.round(got * 1000.0) / 1000.0
            + ". Expected "
            + expected
            + "."
            + hint);
  }

  static void fail(String message) {
    System.out.println(message);
    System.exit(1);
  }
}
