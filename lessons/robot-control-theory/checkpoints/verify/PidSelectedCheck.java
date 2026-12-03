import frc.robot.subsystems.shooter.ShooterConstants;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;

/**
 * Makes the student's ShooterConstants and reads the real values of FLYWHEEL_CONTROL, FLYWHEEL_KV and
 * FLYWHEEL_KP, so any way of writing them (a number, 12.0 / 642, named constants) counts by its value.
 * Prints one line for the student; exits 1 on a failure.
 */
public class PidSelectedCheck {
  static void fail(String message) {
    System.out.println(message);
    System.exit(1);
  }

  static Object read(Object constants, String name) throws Exception {
    Field field;
    try {
      field = ShooterConstants.class.getDeclaredField(name);
    } catch (NoSuchFieldException e) {
      fail("ShooterConstants has no " + name + " any more. Keep the one the lesson gave you.");
      return null;
    }
    field.setAccessible(true);
    return field.get(Modifier.isStatic(field.getModifiers()) ? null : constants);
  }

  static String num(double value) {
    return String.valueOf(Math.round(value * 100000.0) / 100000.0);
  }

  public static void main(String[] args) throws Exception {
    ShooterConstants constants;
    try {
      constants = new ShooterConstants();
    } catch (Throwable e) {
      fail("Making ShooterConstants crashed: " + e);
      return;
    }
    Object control = read(constants, "FLYWHEEL_CONTROL");
    if (control == null || !control.toString().equals("PID")) {
      fail("FLYWHEEL_CONTROL is " + control + ". Finish with FLYWHEEL_CONTROL = FlywheelControl.PID.");
    }
    Object kv_value = read(constants, "FLYWHEEL_KV");
    Object kp_value = read(constants, "FLYWHEEL_KP");
    if (!(kv_value instanceof Number) || !(kp_value instanceof Number)) {
      fail("FLYWHEEL_KV and FLYWHEEL_KP should be numbers (double).");
    }
    double kv = ((Number) kv_value).doubleValue();
    double kp = ((Number) kp_value).doubleValue();
    if (!(kv >= 0.008) || Double.isInfinite(kv)) {
      fail(
          "FLYWHEEL_KV is "
              + num(kv)
              + " - feedforward does most of the work, so it needs to be bigger. Try 12 volts divided by the top speed in radians per second (12 / 642 = 0.0187).");
    }
    if (!(kp > 0) || Double.isInfinite(kp)) {
      fail("FLYWHEEL_KP is " + num(kp) + " - PID needs some feedback (kP greater than 0).");
    }
    System.out.println("PID is selected with kV = " + num(kv) + " and kP = " + num(kp) + ".");
  }
}
