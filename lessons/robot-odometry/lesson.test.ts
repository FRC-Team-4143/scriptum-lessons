// robot-odometry: every script checkpoint fails against the untouched starter and passes against the
// reference solution in solution/. (nt4-value checkpoints need a running simulator, so they
// are not covered here; they read the "Check/..." topics that the provided LessonChecks.java
// publishes - see the lesson's README.)
import { describe, expect, test } from "bun:test";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hasJdk, lessonKit, ROBOT_SRC } from "../../common/tests/lesson-kit";

const L = lessonKit(import.meta.url);

describe.skipIf(!hasJdk)("robot-odometry script checkpoints", () => {
	test("robot-odometry: oi-class fails fresh, passes once OI answers the controller questions and Robot uses it", async () => {
		await L.roundTrip(["oi-class"],
			["OI.java", "Robot.java"],
		);
	}, 30_000);

	test("robot-odometry: a Robot that still uses XboxController fails oi-class", async () => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, ["OI.java"]);
			const result = L.verify(project, "oi-class");
			expect(result.exitCode).not.toBe(0);
			expect(result.text).toContain("XboxController");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	// The solution with OI's two methods written another way. Returns what Verify said.
	const oiWith = async (methods: string, robotEdit?: (text: string) => string) => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, ["OI.java", "Robot.java"]);
			const file = join(project, ROBOT_SRC, "OI.java");
			const text = (await readFile(file, "utf8")).replace(/\n {2}public static double getForward[\s\S]*\n\}/, `\n${methods}\n}`);
			await writeFile(file, text, "utf8");
			if (robotEdit) {
				const robot = join(project, ROBOT_SRC, "Robot.java");
				await writeFile(robot, robotEdit(await readFile(robot, "utf8")), "utf8");
			}
			return L.verify(project, "oi-class");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	};

	test("robot-odometry: oi-class accepts other correct ways to write OI", async () => {
		const local = await oiWith(`  static public double getForward() {
    double y = -driver_controller_.getLeftY();
    return MathUtil.applyDeadband(y, 0.1);
  }

  public static double getTurn() {
    double x = driver_controller_.getLeftX();
    if (Math.abs(x) < 0.1) {
      x = 0.0;
    }
    return x;
  }`);
		expect(local.text).toContain("OI owns the controller");
		expect(local.exitCode).toBe(0);
	}, 30_000);

	test("robot-odometry: a compile error in OI gets one clear line", async () => {
		const result = await oiWith(`  public static double getForward() {
    return MathUtil.applyDeadband(-driver_controller_.getLeftY(), Constants.DEADBAND);
  }

  public static double getTurn() {
    return MathUtil.applyDeadband(driver_controller_.getLeftX(), 0.1);
  }`);
		// This lesson's Constants.java has no DEADBAND.
		expect(result.exitCode).toBe(1);
		expect(result.text).toContain("Your code doesn't compile: OI.java");
		expect(result.text).toContain("DEADBAND");
		expect(result.text.trim().split("\n")).toHaveLength(1);
	}, 30_000);

	test("robot-odometry: oi-class passes a left-over comment in Robot.java", async () => {
		const result = await oiWith(
			`  public static double getForward() {
    return MathUtil.applyDeadband(-driver_controller_.getLeftY(), 0.1);
  }

  public static double getTurn() {
    return MathUtil.applyDeadband(driver_controller_.getLeftX(), 0.1);
  }`,
			(text) => text.replace("  @Override", "  // was: private final XboxController controller_ = new XboxController(0);\n  @Override"),
		);
		expect(result.exitCode).toBe(0);
	}, 30_000);

	test("robot-odometry: the finished challenge still passes oi-class", async () => {
		const project = await L.makeProject();
		try {
			await L.overlayChallenge(project);
			expect(L.verify(project, "oi-class").exitCode).toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("robot-odometry: oi-class fails an OI that reads the stick wrong", async () => {
		const noMinus = await oiWith(`  public static double getForward() {
    return MathUtil.applyDeadband(driver_controller_.getLeftY(), 0.1);
  }

  public static double getTurn() {
    return MathUtil.applyDeadband(driver_controller_.getLeftX(), 0.1);
  }`);
		expect(noMinus.exitCode).not.toBe(0);
		expect(noMinus.text).toContain("getForward() returned -1.0");

		const swapped = await oiWith(`  public static double getForward() {
    return MathUtil.applyDeadband(driver_controller_.getLeftX(), 0.1);
  }

  public static double getTurn() {
    return MathUtil.applyDeadband(-driver_controller_.getLeftY(), 0.1);
  }`);
		expect(swapped.exitCode).not.toBe(0);

		const noDeadband = await oiWith(`  public static double getForward() {
    return -driver_controller_.getLeftY();
  }

  public static double getTurn() {
    return driver_controller_.getLeftX();
  }`);
		expect(noDeadband.exitCode).not.toBe(0);
		expect(noDeadband.text).toContain("deadband");
	}, 30_000);
});
