import com.marswars.mechanisms.FlywheelMech;
import com.marswars.subsystem.MwSubsystem;
import frc.robot.subsystems.shooter.ShooterSubsystem;
import java.lang.reflect.Field;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;

/**
 * Calls the student's bangBang() or feedforward() with the flywheel at chosen speeds, and with chosen
 * SHOOT_VELOCITY and FLYWHEEL_KV values, and checks the duty cycle it sets. How the method is written
 * doesn't matter, only what it does. Prints one line for the student; exits 1 on a failure, 2 when the
 * check can't run here (the caller then reads the code instead).
 *
 * <p>The script takes "final" off FLYWHEEL_KV and SHOOT_VELOCITY in a copy of ShooterConstants, so
 * Java doesn't bake their values into ShooterSubsystem and the check can change them.
 */
public class ShooterControlCheck {
  /** Set once the check has changed the student's constants, to explain a typed-in number. */
  static String changed_note = "";

  static void fail(String message) {
    System.out.println(message + changed_note);
    System.exit(1);
  }

  static String where(Throwable e) {
    for (StackTraceElement frame : e.getStackTrace()) {
      if ("ShooterSubsystem.java".equals(frame.getFileName())) {
        return " (ShooterSubsystem.java line " + frame.getLineNumber() + ")";
      }
    }
    return "";
  }

  static String num(double value) {
    if (Double.isNaN(value)) return "nothing";
    return String.valueOf(Math.round(value * 10000.0) / 10000.0);
  }

  static ShooterSubsystem shooter;
  static Object constants;
  static String method_name;

  static Field constant(String name) throws Exception {
    Field field;
    try {
      field = constants.getClass().getDeclaredField(name);
    } catch (NoSuchFieldException e) {
      fail("ShooterConstants has no " + name + " any more. Keep the one the lesson gave you.");
      return null;
    }
    field.setAccessible(true);
    if (Modifier.isFinal(field.getModifiers())) {
      // The script couldn't take "final" off it, so changing it here wouldn't reach the code.
      System.exit(2);
    }
    return field;
  }

  static void set(String name, double value) throws Exception {
    Field field = constant(name);
    try {
      field.set(Modifier.isStatic(field.getModifiers()) ? null : constants, value);
    } catch (IllegalArgumentException e) {
      // Not a double (an int, say): the check can't change it, so read the code instead.
      System.exit(2);
    }
  }

  static double get(String name) throws Exception {
    Field field = constant(name);
    return ((Number) field.get(Modifier.isStatic(field.getModifiers()) ? null : constants))
        .doubleValue();
  }

  /** Runs the student's method with the flywheel at this speed; returns the duty cycle it set. */
  static double run(double velocity) throws Exception {
    for (FlywheelMech flywheel : FlywheelMech.made) {
      flywheel.forget();
      flywheel.velocity = velocity;
    }
    Method method = ShooterSubsystem.class.getDeclaredMethod(method_name);
    method.setAccessible(true);
    try {
      method.invoke(shooter);
    } catch (InvocationTargetException e) {
      Throwable cause = e.getCause();
      fail(method_name + "() crashed" + where(cause) + ": " + cause);
    }
    FlywheelMech told = null;
    for (FlywheelMech flywheel : FlywheelMech.made) {
      if (flywheel.last_mode != null) told = flywheel;
    }
    if (told == null) {
      fail(
          "With the flywheel at "
              + num(velocity)
              + " rad/s, "
              + method_name
              + "() didn't tell the flywheel anything. Call flywheel_.setTargetDutyCycle(...).");
    }
    if (!told.last_mode.equals("duty")) {
      fail(
          method_name
              + "() gave the flywheel a "
              + told.last_mode
              + ". This step runs it with a duty cycle: use flywheel_.setTargetDutyCycle(...).");
    }
    return told.last_value;
  }

  static void bangBang(double target) throws Exception {
    set("SHOOT_VELOCITY", target);
    double[] slow = {0.0, 0.5 * target, 0.97 * target};
    double[] fast = {1.03 * target, 1.5 * target};
    double[] slow_duty = new double[slow.length];
    double[] fast_duty = new double[fast.length];
    for (int i = 0; i < slow.length; i++) slow_duty[i] = run(slow[i]);
    for (int i = 0; i < fast.length; i++) fast_duty[i] = run(fast[i]);
    boolean backwards = true;
    for (double duty : slow_duty) backwards &= Math.abs(duty) < 1e-9;
    for (double duty : fast_duty) backwards &= Math.abs(duty - 1.0) < 1e-9;
    if (backwards) {
      fail(
          "bangBang() gives full power when the flywheel is already faster than SHOOT_VELOCITY ("
              + num(target)
              + "), and none when it's slower. Check which way your < or > points: 1.0 goes with \"slower than SHOOT_VELOCITY\".");
    }
    for (int i = 0; i < slow.length; i++) {
      if (Math.abs(slow_duty[i] - 1.0) > 1e-9) {
        fail(
            "With the flywheel at "
                + num(slow[i])
                + " rad/s, slower than SHOOT_VELOCITY ("
                + num(target)
                + "), bangBang() set the duty cycle to "
                + num(slow_duty[i])
                + ". Too slow should mean full power: flywheel_.setTargetDutyCycle(1.0).");
      }
    }
    for (int i = 0; i < fast.length; i++) {
      if (Math.abs(fast_duty[i]) > 1e-9) {
        fail(
            "With the flywheel at "
                + num(fast[i])
                + " rad/s, faster than SHOOT_VELOCITY ("
                + num(target)
                + "), bangBang() set the duty cycle to "
                + num(fast_duty[i])
                + ". Fast enough should mean no power: flywheel_.setTargetDutyCycle(0.0).");
      }
    }
  }

  static void feedforward(double kv, double target) throws Exception {
    set("FLYWHEEL_KV", kv);
    set("SHOOT_VELOCITY", target);
    double want = kv * target / 12.0;
    // Feedforward doesn't measure, so the flywheel's speed shouldn't matter.
    double[] speeds = {0.0, 0.8 * target};
    for (double velocity : speeds) {
      double duty = run(velocity);
      if (Math.abs(duty - want) <= 0.02 * want) continue;
      String with =
          "With FLYWHEEL_KV = " + kv + " and SHOOT_VELOCITY = " + num(target) + ", feedforward()";
      if (Math.abs(duty - kv * target) <= 0.02 * kv * target) {
        fail(
            with
                + " set the duty cycle to "
                + num(duty)
                + ". That's the volts. A duty cycle is a fraction of the 12 volt battery, so divide the volts by 12.0 first.");
      }
      if (Math.abs(duty) < 1e-9) {
        fail(
            with
                + " set the duty cycle to 0.0. It should work out volts = FLYWHEEL_KV x SHOOT_VELOCITY, divide by 12.0, and pass that to flywheel_.setTargetDutyCycle(...).");
      }
      fail(
          with
              + " set the duty cycle to "
              + num(duty)
              + ", but "
              + kv
              + " x "
              + num(target)
              + " / 12.0 is "
              + num(want)
              + ". Work out volts = FLYWHEEL_KV x SHOOT_VELOCITY, then divide by 12.0.");
    }
  }

  public static void main(String[] args) throws Exception {
    String mode = args.length > 0 ? args[0] : "";
    method_name = mode.equals("feedforward") ? "feedforward" : "bangBang";
    try {
      shooter = ShooterSubsystem.getInstance();
    } catch (Throwable e) {
      fail("Making the ShooterSubsystem crashed" + where(e) + ": " + e);
      return;
    }
    if (FlywheelMech.made.isEmpty()) {
      fail(
          "The ShooterSubsystem never makes its FlywheelMech. Keep the flywheel_ = new FlywheelMech(...) line in the constructor.");
    }
    try {
      ShooterSubsystem.class.getDeclaredMethod(method_name);
    } catch (NoSuchMethodException e) {
      fail(
          "Can't find "
              + method_name
              + "() in ShooterSubsystem. Keep the method the lesson gave you (with no parameters) and write your code inside it.");
    }
    Field field = MwSubsystem.class.getDeclaredField("CONSTANTS");
    field.setAccessible(true);
    constants = field.get(shooter);

    double target = get("SHOOT_VELOCITY");
    if (mode.equals("feedforward")) {
      // The lesson's numbers first, then others, so a fixed number can't pass.
      feedforward(0.0187, target);
      changed_note =
          " (The check changed these numbers, to make sure feedforward() uses CONSTANTS.FLYWHEEL_KV and CONSTANTS.SHOOT_VELOCITY and not typed-in numbers.)";
      feedforward(0.03, 200.0);
      System.out.println("feedforward() is written.");
    } else {
      bangBang(target);
      changed_note =
          " (The check changed SHOOT_VELOCITY to 200 here, to make sure bangBang() uses CONSTANTS.SHOOT_VELOCITY and not a typed-in number.)";
      bangBang(200.0);
      System.out.println("bangBang() is written.");
    }
  }
}
