package edu.wpi.first.wpilibj;

/** A stopwatch that never moves: the checks don't need real time. */
public class Timer {
  public Timer() {}

  public static double getFPGATimestamp() {
    return 0.0;
  }

  public static double getTimestamp() {
    return 0.0;
  }

  public double get() {
    return 0.0;
  }

  public void start() {}

  public void stop() {}

  public void reset() {}

  public void restart() {}

  public boolean hasElapsed(double seconds) {
    return false;
  }

  public boolean isRunning() {
    return false;
  }
}
