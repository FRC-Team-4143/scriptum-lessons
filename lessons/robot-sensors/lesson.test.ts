// robot-sensors: every script checkpoint fails against the untouched starter and passes against the
// reference solution in solution/. (nt4-value checkpoints need a running simulator, so they
// are not covered here; they read the "Check/..." topics that the provided LessonChecks.java
// publishes - see the lesson's README.)
import { describe, expect, test } from "bun:test";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hasJdk, lessonKit, ROBOT_SRC } from "../../common/tests/lesson-kit";

const L = lessonKit(import.meta.url);

describe("robot-sensors starts with the gear ratio wrong", () => {
	const ratio = async (path: string) => {
		const text = await readFile(new URL(path, import.meta.url), "utf8");
		return text.match(/GEAR_RATIO = ([\d.]+);/)?.[1];
	};

	test("the starter says 1.0 and the solution has the real gearbox", async () => {
		expect(await ratio("./project/src/main/java/frc/robot/Constants.java")).toBe("1.0");
		expect(await ratio("./solution/Constants.java")).toBe("10.71");
	});
});

describe.skipIf(!hasJdk)("robot-sensors script checkpoints", () => {
	test("robot-sensors: deadband fails fresh, passes once the constant (in Constants.java) and ifs are written", async () => {
		await L.roundTrip(["deadband"], ["Robot.java", "Constants.java"]);
	}, 30_000);

	test("robot-sensors: the deadband check needs an if on both sticks", async () => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, ["Robot.java", "Constants.java"]);
			const file = join(project, ROBOT_SRC, "Robot.java");
			const text = (await readFile(file, "utf8")).replace(
				/if \(Math\.abs\(turn\) < Constants\.DEADBAND\) \{\s*turn = 0\.0;\s*\}/,
				"",
			);
			await writeFile(file, text, "utf8");
			expect(L.verify(project, "deadband").exitCode).not.toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	// The solution with one method's body rewritten another way. Returns what Verify said.
	const sensorsWith = async (method: "teleopPeriodic" | "autonomousPeriodic", body: string, constants?: string) => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, ["Robot.java", "Constants.java"]);
			const file = join(project, ROBOT_SRC, "Robot.java");
			let text = (await readFile(file, "utf8")).replace(
				new RegExp(`public void ${method}\\(\\) \\{[\\s\\S]*?\\n {2}\\}`),
				`public void ${method}() {\n${body}\n  }`,
			);
			if (body.includes("MathUtil")) text = text.replace("package frc.robot;\n", "package frc.robot;\n\nimport edu.wpi.first.math.MathUtil;\n");
			await writeFile(file, text, "utf8");
			if (constants) {
				const cfile = join(project, ROBOT_SRC, "Constants.java");
				const ctext = (await readFile(cfile, "utf8")).replace("public static final double DEADBAND = 0.1;", constants);
				await writeFile(cfile, ctext, "utf8");
			}
			return L.verify(project, "deadband");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	};

	test("robot-sensors: deadband accepts other correct ways to write the deadband and bang-bang", async () => {
		const applyDeadband = await sensorsWith("teleopPeriodic", `    double forward = MathUtil.applyDeadband(-controller_.getLeftY(), Constants.DEADBAND);
    double turn = MathUtil.applyDeadband(controller_.getLeftX(), Constants.DEADBAND);
    drive_.setDutyCycles(forward + turn, forward - turn);`, "final static double DEADBAND = 0.1;");
		expect(applyDeadband.text).toContain("ignores small stick pushes");
		expect(applyDeadband.exitCode).toBe(0);

		const lessOrEqual = await sensorsWith("teleopPeriodic", `    double forward = -controller_.getLeftY();
    double turn = controller_.getLeftX();
    if (Math.abs(forward) <= Constants.DEADBAND) forward = 0;
    if (Math.abs(turn) <= Constants.DEADBAND) turn = 0;
    drive_.setDutyCycles(forward + turn, forward - turn);`);
		expect(lessOrEqual.exitCode).toBe(0);

		const ternary = await sensorsWith("teleopPeriodic", `    double forward = -controller_.getLeftY();
    double turn = controller_.getLeftX();
    forward = Math.abs(forward) < Constants.DEADBAND ? 0.0 : forward;
    turn = Math.abs(turn) < Constants.DEADBAND ? 0.0 : turn;
    drive_.setDutyCycles(forward + turn, forward - turn);`);
		expect(ternary.exitCode).toBe(0);

		const flipped = await sensorsWith("autonomousPeriodic", `    if (distance_meters_ >= 2.0) {
      drive_.setDutyCycles(0.0, 0.0);
    } else {
      drive_.setDutyCycles(0.4, 0.4);
    }`);
		expect(flipped.exitCode).toBe(0);

		const ternaryAuto = await sensorsWith("autonomousPeriodic", `    double power = distance_meters_ < 2.0 ? 0.4 : 0.0;
    drive_.setDutyCycles(power, power);`);
		expect(ternaryAuto.exitCode).toBe(0);
	}, 30_000);

	test("robot-sensors: the finished challenge still passes deadband", async () => {
		const project = await L.makeProject();
		try {
			await L.overlayChallenge(project);
			const result = L.verify(project, "deadband");
			expect(result.text).toContain("ignores small stick pushes");
			expect(result.exitCode).toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("robot-sensors: deadband fails a deadband or bang-bang that doesn't work", async () => {
		// The number typed in instead of Constants.DEADBAND.
		const typed = await sensorsWith("teleopPeriodic", `    double forward = MathUtil.applyDeadband(-controller_.getLeftY(), 0.1);
    double turn = MathUtil.applyDeadband(controller_.getLeftX(), Constants.DEADBAND);
    drive_.setDutyCycles(forward + turn, forward - turn);`);
		expect(typed.exitCode).not.toBe(0);
		expect(typed.text).toContain("ignores 0.05 but not 0.15");

		// No Math.abs: pulling back at any speed counts as "small".
		const noAbs = await sensorsWith("teleopPeriodic", `    double forward = -controller_.getLeftY();
    double turn = controller_.getLeftX();
    if (forward < Constants.DEADBAND) forward = 0.0;
    if (turn < Constants.DEADBAND) turn = 0.0;
    drive_.setDutyCycles(forward + turn, forward - turn);`);
		expect(noAbs.exitCode).not.toBe(0);
		expect(noAbs.text).toContain("pulled back 0.5");

		// Comparison the wrong way round: stops before 2 m and drives after.
		const backwards = await sensorsWith("autonomousPeriodic", `    if (distance_meters_ > 2.0) {
      drive_.setDutyCycles(0.4, 0.4);
    } else {
      drive_.setDutyCycles(0.0, 0.0);
    }`);
		expect(backwards.exitCode).not.toBe(0);
		expect(backwards.text).toContain("at 0.5 m");

		// Never stops.
		const neverStops = await sensorsWith("autonomousPeriodic", "    drive_.setDutyCycles(0.4, 0.4);");
		expect(neverStops.exitCode).not.toBe(0);
		expect(neverStops.text).toContain("should stop");
	}, 30_000);

	test("robot-sensors: a compile error gets one clear line", async () => {
		const result = await sensorsWith("teleopPeriodic", "    double forward = -controller_.getLeftY() * Constants.DEADBAND\n    drive_.setDutyCycles(forward, forward);");
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("Your code doesn't compile: Robot.java");
		expect(result.text.trim().split("\n")).toHaveLength(1);
	}, 30_000);

	test("robot-sensors: log-it fails fresh, passes once the three MwLog.log lines are written", async () => {
		await L.roundTrip(["log-it"], ["Robot.java"]);
	}, 30_000);

	test("robot-sensors: the log-it check wants each key spelled exactly, inside robotPeriodic()", async () => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, ["Robot.java"]);
			const file = join(project, ROBOT_SRC, "Robot.java");
			const solved = await readFile(file, "utf8");

			await writeFile(file, solved.replace('"Robot/LinearSpeed"', '"Robot/Linearspeed"'), "utf8");
			const typo = L.verify(project, "log-it");
			expect(typo.exitCode).not.toBe(0);
			expect(typo.text).toContain("capitals");

			await writeFile(file, solved.replace('"Robot/Distance", distance_meters_', '"Robot/Distance", linear_speed'), "utf8");
			expect(L.verify(project, "log-it").exitCode).not.toBe(0);

			const line = 'MwLog.log("Robot/AngularSpeed", angular_speed);';
			const moved = solved.replace(line, "").replace("public void teleopPeriodic() {", `public void teleopPeriodic() {\n    ${line}`);
			await writeFile(file, moved, "utf8");
			expect(L.verify(project, "log-it").exitCode).not.toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("robot-sensors: the deadband check needs the constant in Constants.java", async () => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, ["Robot.java"]);
			expect(L.verify(project, "deadband").exitCode).not.toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);
});
