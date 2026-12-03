// robot-drivetrain: every script checkpoint fails against the untouched starter and passes against the
// reference solution in solution/. (nt4-value checkpoints need a running simulator, so they
// are not covered here; they read the "Check/..." topics that the provided LessonChecks.java
// publishes - see the lesson's README.)
import { describe, expect, test } from "bun:test";
import { readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { hasJdk, lessonKit, ROBOT_SRC } from "../../common/tests/lesson-kit";

const L = lessonKit(import.meta.url);

describe("robot-drivetrain starts with the right motor not inverted", () => {
	const line = (text: string) => text.split("\n").find((l) => l.includes("RIGHT_MOTORS")) ?? "";

	test("the starter leaves it wrong, so the robot spins until the student fixes it", async () => {
		const text = await readFile(new URL("./project/src/main/java/frc/robot/Constants.java", import.meta.url), "utf8");
		expect(line(text)).toContain("motor(2, false)");
	});

	test("the solution inverts it", async () => {
		const text = await readFile(new URL("./solution/Constants.java", import.meta.url), "utf8");
		expect(line(text)).toContain("motor(2, true)");
	});
});

describe.skipIf(!hasJdk)("robot-drivetrain script checkpoints", () => {
	test("robot-drivetrain: teleop-code fails fresh, passes once solved", async () => {
		await L.roundTrip(["teleop-code"], ["Robot.java"]);
	}, 30_000);

	// The solution's teleopPeriodic() body, rewritten another way. Returns what Verify said.
	const teleopWith = async (body: string) => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, ["Robot.java"]);
			const file = join(project, ROBOT_SRC, "Robot.java");
			const text = (await readFile(file, "utf8")).replace(
				/public void teleopPeriodic\(\) \{[\s\S]*?\n {2}\}/,
				`public void teleopPeriodic() {\n${body}\n  }`,
			);
			if (body.includes("MathUtil")) {
				await writeFile(file, text.replace("package frc.robot;\n", "package frc.robot;\n\nimport edu.wpi.first.math.MathUtil;\n"), "utf8");
			} else {
				await writeFile(file, text, "utf8");
			}
			return L.verify(project, "teleop-code");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	};

	test("robot-drivetrain: teleop-code accepts other correct ways to write arcade drive", async () => {
		const clamped = await teleopWith(`    double forward = -controller_.getLeftY();
    double turn = controller_.getLeftX();
    drive_.setDutyCycles(MathUtil.clamp(forward + turn, -1, 1), MathUtil.clamp(forward - turn, -1, 1));`);
		expect(clamped.text).toContain("arcade drive works");
		expect(clamped.exitCode).toBe(0);

		const inline = await teleopWith(`    double forward = -controller_.getLeftY();
    double turn = controller_.getLeftX();
    double left = MathUtil.clamp(forward + turn, -1.0, 1.0), right = MathUtil.clamp(turn * -1 + forward, -1.0, 1.0);
    drive_.setDutyCycles(left, right);`);
		expect(inline.exitCode).toBe(0);
	}, 30_000);

	test("robot-drivetrain: the finished challenge still passes teleop-code", async () => {
		const project = await L.makeProject();
		try {
			await L.overlayChallenge(project);
			expect(L.verify(project, "teleop-code").exitCode).toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("robot-drivetrain: teleop-code fails arcade drive that doesn't drive right", async () => {
		// Tank drive from step 1: never turns on the left stick X.
		const tank = await teleopWith(`    double left_speed = -controller_.getLeftY();
    double right_speed = -controller_.getRightY();
    drive_.setDutyCycles(left_speed, right_speed);`);
		expect(tank.exitCode).not.toBe(0);
		expect(tank.text).toContain("both sides use forward");

		// Turn signs swapped: turns the wrong way.
		const swapped = await teleopWith(`    double forward = -controller_.getLeftY();
    double turn = controller_.getLeftX();
    drive_.setDutyCycles(forward - turn, forward + turn);`);
		expect(swapped.exitCode).not.toBe(0);
		expect(swapped.text).toContain("turns the wrong way");

		// No minus sign on the stick Y: drives backward.
		const backward = await teleopWith(`    double forward = controller_.getLeftY();
    double turn = controller_.getLeftX();
    drive_.setDutyCycles(forward + turn, forward - turn);`);
		expect(backward.exitCode).not.toBe(0);
		expect(backward.text).toContain("minus sign");

		// Right side forgets the turn (the old test's case).
		const noTurn = await teleopWith(`    double forward = -controller_.getLeftY();
    double turn = controller_.getLeftX();
    drive_.setDutyCycles(forward + turn, forward);`);
		expect(noTurn.exitCode).not.toBe(0);
	}, 30_000);

	test("robot-drivetrain: teleop-code wants the lesson's own variables", async () => {
		const result = await teleopWith(
			"    drive_.setDutyCycles(-controller_.getLeftY() + controller_.getLeftX(), -controller_.getLeftY() - controller_.getLeftX());",
		);
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("double variables");
	}, 30_000);

	test("robot-drivetrain: a compile error gets one clear line", async () => {
		const result = await teleopWith("    double forward = -controller_.getLeftY()\n    drive_.setDutyCycles(forward, forward);");
		expect(result.exitCode).not.toBe(0);
		expect(result.text).toContain("Your code doesn't compile: Robot.java");
		expect(result.text.trim().split("\n")).toHaveLength(1);
	}, 30_000);
});

// The advanced challenge: the required solution must not pass it, and neither must half of it.
describe.skipIf(!hasJdk)("robot-drivetrain advanced challenge", () => {
	test("plain arcade drive doesn't pass", async () => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, ["Robot.java"]);
			const result = L.verify(project, "challenge-driver-sticks");
			expect(result.exitCode).not.toBe(0);
			expect(result.text).toContain("Expected left 0.25");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("squaring without keeping the sign doesn't pass", async () => {
		const project = await L.makeProject();
		try {
			await L.overlayChallenge(project);
			const file = join(project, ROBOT_SRC, "Robot.java");
			const text = (await readFile(file, "utf8")).replace("forward * Math.abs(forward)", "forward * forward");
			await writeFile(file, text, "utf8");
			expect(L.verify(project, "challenge-driver-sticks").exitCode).not.toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("squaring without shrinking both sides doesn't pass", async () => {
		const project = await L.makeProject();
		try {
			await L.overlayChallenge(project);
			const file = join(project, ROBOT_SRC, "Robot.java");
			const text = (await readFile(file, "utf8")).replace("Math.max(1.0, Math.abs(forward) + Math.abs(turn))", "1.0");
			await writeFile(file, text, "utf8");
			expect(L.verify(project, "challenge-driver-sticks").exitCode).not.toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);
});
