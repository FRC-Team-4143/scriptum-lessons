// robot-control-theory: every script checkpoint fails against the untouched starter and passes against the
// reference solution in solution/. (nt4-value checkpoints need a running simulator, so they
// are not covered here; they read the "Check/..." topics that the provided LessonChecks.java
// publishes - see the lesson's README.)
import { describe, expect, test } from "bun:test";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hasJdk, lessonKit, ROBOT_SRC } from "../../common/tests/lesson-kit";

const L = lessonKit(import.meta.url);

describe.skipIf(!hasJdk)("robot-control-theory script checkpoints", () => {
	test("robot-control-theory: bang-bang, feedforward and PID checks fail fresh, pass once solved", async () => {
		await L.roundTrip(["bang-bang-written", "feedforward-written", "pid-selected"],
			[
				"subsystems/shooter/ShooterSubsystem.java",
				"subsystems/shooter/ShooterConstants.java",
			],
		);
	}, 30_000);

	test("robot-control-theory: feedback-free PID gains (kP of zero) fail pid-selected", async () => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, [
				"subsystems/shooter/ShooterConstants.java",
			]);
			const file = join(project, ROBOT_SRC, "subsystems/shooter/ShooterConstants.java");
			const text = (await readFile(file, "utf8")).replace(
				/FLYWHEEL_KP = [0-9.]+;/,
				"FLYWHEEL_KP = 0.0;",
			);
			await writeFile(file, text, "utf8");
			const result = L.verify(project, "pid-selected");
			expect(result.exitCode).not.toBe(0);
			expect(result.text).toContain("kP");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);
});

// The three script checkpoints compile the student's shooter against stand-ins (checkpoints/verify/stubs)
// and call it, so any correct way of writing it passes and wrong behaviour fails.
describe.skipIf(!hasJdk)("robot-control-theory checks behaviour, not style", () => {
	const SHOOTER = "subsystems/shooter/ShooterSubsystem.java";
	const CONSTANTS = "subsystems/shooter/ShooterConstants.java";
	const BANG_BANG = `if (flywheel_.getCurrentVelocity() < CONSTANTS.SHOOT_VELOCITY) {
      flywheel_.setTargetDutyCycle(1.0);
    } else {
      flywheel_.setTargetDutyCycle(0.0);
    }`;
	const FEEDFORWARD = `double volts = CONSTANTS.FLYWHEEL_KV * CONSTANTS.SHOOT_VELOCITY;
    flywheel_.setTargetDutyCycle(volts / 12.0);`;

	/** Applies the solution files, makes each [file, from, to] replacement, and runs one checkpoint. */
	async function check(checkpoint: string, files: string[], edits: [string, string, string][]) {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, files);
			for (const [file, from, to] of edits) {
				const path = join(project, ROBOT_SRC, file);
				const before = await readFile(path, "utf8");
				expect(before).toContain(from);
				await writeFile(path, before.replace(from, to), "utf8");
			}
			return L.verify(project, checkpoint);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}

	test("bang-bang: a ternary with 1 / 0 passes", async () => {
		const result = await check("bang-bang-written", [SHOOTER], [[SHOOTER, BANG_BANG,
			"flywheel_.setTargetDutyCycle(flywheel_.getCurrentVelocity() < CONSTANTS.SHOOT_VELOCITY ? 1 : 0);"]]);
		expect(result).toMatchObject({ exitCode: 0 });
	}, 30_000);

	test("bang-bang: an error variable and a helper method pass", async () => {
		const result = await check("bang-bang-written", [SHOOTER], [[SHOOTER, BANG_BANG,
			`double error = CONSTANTS.SHOOT_VELOCITY - flywheel_.getCurrentVelocity();
    flywheel_.setTargetDutyCycle(powerFor(error));
  }

  private double powerFor(double error) {
    if (error > 0) {
      return 1.0;
    }
    return 0.0;`]]);
		expect(result).toMatchObject({ exitCode: 0 });
	}, 30_000);

	test("bang-bang: passes before feedforward or the constants are done", async () => {
		const project = await L.makeProject();
		try {
			const path = join(project, ROBOT_SRC, SHOOTER);
			const before = await readFile(path, "utf8");
			await writeFile(path, before.replace(
				/private void bangBang\(\) \{\s*flywheel_\.setTargetDutyCycle\(0\.0\);/,
				`private void bangBang() {\n    ${BANG_BANG}`,
			), "utf8");
			expect(L.verify(project, "bang-bang-written")).toMatchObject({ exitCode: 0 });
			expect(L.verify(project, "feedforward-written").exitCode).not.toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("bang-bang: the comparison the wrong way round fails", async () => {
		const result = await check("bang-bang-written", [SHOOTER], [[SHOOTER,
			"getCurrentVelocity() < CONSTANTS.SHOOT_VELOCITY", "getCurrentVelocity() > CONSTANTS.SHOOT_VELOCITY"]]);
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("< or >");
	}, 30_000);

	test("bang-bang: a typed-in 300 instead of SHOOT_VELOCITY fails", async () => {
		const result = await check("bang-bang-written", [SHOOTER], [[SHOOTER,
			"getCurrentVelocity() < CONSTANTS.SHOOT_VELOCITY", "getCurrentVelocity() < 300"]]);
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("typed-in number");
	}, 30_000);

	test("feedforward: a braced clamp before setTargetDutyCycle passes", async () => {
		const result = await check("feedforward-written", [SHOOTER], [[SHOOTER, FEEDFORWARD,
			`double duty = CONSTANTS.FLYWHEEL_KV * CONSTANTS.SHOOT_VELOCITY / 12.0;
    if (duty > 1.0) {
      duty = 1.0;
    }
    flywheel_.setTargetDutyCycle(duty);`]]);
		expect(result).toMatchObject({ exitCode: 0 });
	}, 30_000);

	test("feedforward: dividing by a named nominal-volts constant passes", async () => {
		const result = await check("feedforward-written", [SHOOTER, CONSTANTS], [
			[CONSTANTS, "  public final double SHOOT_VELOCITY", "  public static final double kNominalVolts = 12.0;\n  public final double SHOOT_VELOCITY"],
			[SHOOTER, FEEDFORWARD,
				"flywheel_.setTargetDutyCycle(CONSTANTS.SHOOT_VELOCITY * CONSTANTS.FLYWHEEL_KV / ShooterConstants.kNominalVolts);"],
		]);
		expect(result).toMatchObject({ exitCode: 0 });
	}, 30_000);

	test("feedforward: forgetting to divide by 12 fails", async () => {
		const result = await check("feedforward-written", [SHOOTER], [[SHOOTER, "volts / 12.0", "volts"]]);
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("divide the volts by 12.0");
	}, 30_000);

	test("feedforward: a typed-in kV instead of FLYWHEEL_KV fails", async () => {
		const result = await check("feedforward-written", [SHOOTER], [[SHOOTER, "CONSTANTS.FLYWHEEL_KV *", "0.0187 *"]]);
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("typed-in numbers");
	}, 30_000);

	test("feedforward: a compile error gets one clear line", async () => {
		const result = await check("feedforward-written", [SHOOTER], [[SHOOTER, "volts / 12.0);", "volts / 12.0)"]]);
		expect(result.exitCode).not.toBe(0);
		expect(result.text.trim()).toMatch(/^Your code doesn't compile: ShooterSubsystem\.java:\d+: error: ';' expected$/);
	}, 30_000);

	test("pid-selected: kV worked out from named constants passes", async () => {
		const result = await check("pid-selected", [CONSTANTS], [[CONSTANTS, "public final double FLYWHEEL_KV = 0.0187;",
			`public final double NOMINAL_VOLTS = 12.0;
  public final double FREE_SPEED_RAD_PER_S = 642.0;
  public final double FLYWHEEL_KV = NOMINAL_VOLTS / FREE_SPEED_RAD_PER_S;`]]);
		expect(result).toMatchObject({ exitCode: 0 });
		expect(result.text).toContain("kV = 0.01869");
	}, 30_000);

	test("pid-selected: kV written as 12.0 / 642 passes", async () => {
		const result = await check("pid-selected", [CONSTANTS], [[CONSTANTS, "FLYWHEEL_KV = 0.0187;", "FLYWHEEL_KV = 12.0 / 642;"]]);
		expect(result).toMatchObject({ exitCode: 0 });
	}, 30_000);

	test("pid-selected: kV of 1.0 / 642 (far too small) fails", async () => {
		const result = await check("pid-selected", [CONSTANTS], [[CONSTANTS, "FLYWHEEL_KV = 0.0187;", "FLYWHEEL_KV = 1.0 / 642;"]]);
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("FLYWHEEL_KV is 0.00156");
	}, 30_000);

	test("the finished challenge still passes the required checks", async () => {
		const project = await L.makeProject();
		try {
			await L.overlayChallenge(project);
			for (const checkpoint of ["bang-bang-written", "feedforward-written", "pid-selected"]) {
				expect({ checkpoint, ...L.verify(project, checkpoint) }).toMatchObject({ checkpoint, exitCode: 0 });
			}
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);
});

// The advanced challenge: each of the things that separate a real controller from the formula has to
// be there, and the shooter has to use it.
describe.skipIf(!hasJdk)("robot-control-theory advanced challenge", () => {
	const PID = "subsystems/shooter/FlywheelPid.java";
	const SHOOTER = "subsystems/shooter/ShooterSubsystem.java";
	async function broken(file: string, from: string, to: string) {
		const project = await L.makeProject();
		try {
			await L.overlayChallenge(project);
			const path = join(project, ROBOT_SRC, file);
			const before = await readFile(path, "utf8");
			expect(before).toContain(from);
			await writeFile(path, before.replace(from, to), "utf8");
			return L.verify(project, "challenge-own-pid");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}

	test("the required solution doesn't pass", async () => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, [SHOOTER]);
			expect(L.verify(project, "challenge-own-pid").exitCode).not.toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("no anti-windup doesn't pass", async () => {
		const result = await broken(PID, "if (close && !stuck) {", "if (true) {");
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("windup");
	}, 30_000);

	test("derivative on the error, which kicks when the target moves, doesn't pass", async () => {
		const project = await L.makeProject();
		try {
			await L.overlayChallenge(project);
			const path = join(project, ROBOT_SRC, PID);
			const text = (await readFile(path, "utf8"))
				.replace("slope = (measured - last_measured_) / dt_seconds;", "slope = (-error - last_measured_) / dt_seconds;")
				.replace("last_measured_ = measured;", "last_measured_ = -error;");
			await writeFile(path, text, "utf8");
			const result = L.verify(project, "challenge-own-pid");
			expect(result.exitCode).not.toBe(0);
			expect(result.text).toContain("kick");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("no clamp doesn't pass", async () => {
		const result = await broken(PID, "return Math.max(-MAX_VOLTS, Math.min(MAX_VOLTS, volts));", "return volts;");
		expect(result.exitCode).not.toBe(0);
	}, 30_000);

	test("a PID the shooter never uses doesn't pass", async () => {
		const result = await broken(SHOOTER, "my_pid_.calculate(", "my_pid_.calculateOld(");
		expect(result.exitCode).not.toBe(0);
	}, 30_000);
});
