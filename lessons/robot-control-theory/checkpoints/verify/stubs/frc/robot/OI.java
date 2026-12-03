package frc.robot;

/** Stands in for the lesson's OI. The checks call the shooter's methods directly, so no button is held. */
public abstract class OI {
  public static double getForward() {
    return 0.0;
  }

  public static double getTurn() {
    return 0.0;
  }

  public static boolean getShootButton() {
    return false;
  }

  public static boolean getIndexButton() {
    return false;
  }

  public static boolean getLaunchButton() {
    return false;
  }
}
