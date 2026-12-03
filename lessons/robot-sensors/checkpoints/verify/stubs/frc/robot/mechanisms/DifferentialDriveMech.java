package frc.robot.mechanisms;

/** Stands in for the real drivetrain: the check sets what the sensors read, and it remembers the outputs. */
public class DifferentialDriveMech {
  public static double left = Double.NaN;
  public static double right = Double.NaN;
  public static double left_position_rad = 0.0;
  public static double right_position_rad = 0.0;
  public static double left_velocity_rad_per_sec = 0.0;
  public static double right_velocity_rad_per_sec = 0.0;

  public DifferentialDriveMech(Object left_configs, Object right_configs) {}

  public void setDutyCycles(double left_output, double right_output) {
    left = left_output;
    right = right_output;
  }

  public double getLeftPositionRad() {
    return left_position_rad;
  }

  public double getRightPositionRad() {
    return right_position_rad;
  }

  public double getLeftVelocityRadPerSec() {
    return left_velocity_rad_per_sec;
  }

  public double getRightVelocityRadPerSec() {
    return right_velocity_rad_per_sec;
  }

  public void resetEncoders() {}
}
