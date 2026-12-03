// robot-state-machines: every script checkpoint fails against the untouched starter and passes against the
// reference solution in solution/. (nt4-value checkpoints need a running simulator, so they
// are not covered here; they read the "Check/..." topics that the provided LessonChecks.java
// publishes - see the lesson's README.)
import { describe, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import { hasJdk, lessonKit, ROBOT_SRC, run } from "../../common/tests/lesson-kit";

const L = lessonKit(import.meta.url);

describe.skipIf(!hasJdk)("robot-state-machines script checkpoints", () => {
	test("robot-state-machines: robot states fail fresh, pass once solved", async () => {
		await L.roundTrip(["robot-states"],
			["OI.java", "RobotContainer.java"],
		);
	}, 30_000);

	// robot-states only checks that the pieces are there; spin-up-first and recovers-from-launch
	// prove in the simulator that they work. So any way of writing the bindings passes.
	const SOLVED = ["OI.java", "RobotContainer.java"];
	const BINDINGS = /driver_controller_\s*\.rightBumper\(\)[\s\S]*simulateBallLaunch\(\)\)\);/;
	/** The solved project with OI's two bindings replaced by `bindings`; robot-states' result. */
	const withBindings = async (bindings: string, editRc?: (rc: string) => string) => {
		const project = await L.makeProject();
		try {
			await L.applySolution(project, SOLVED);
			const oi = join(project, ROBOT_SRC, "OI.java");
			const text = readFileSync(oi, "utf8");
			expect(text).toMatch(BINDINGS);
			writeFileSync(oi, text.replace(BINDINGS, bindings));
			if (editRc) {
				const rc = join(project, ROBOT_SRC, "RobotContainer.java");
				writeFileSync(rc, editRc(readFileSync(rc, "utf8")));
			}
			return L.verify(project, "robot-states");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	};

	test("robot-states accepts other correct ways to bind the buttons", async () => {
		const right: Record<string, string> = {
			"onTrue + onFalse with runOnce": `driver_controller_.rightBumper()
        .onTrue(Commands.runOnce(() -> robot.setWantedState(RobotStates.SHOOT)))
        .onFalse(Commands.runOnce(() -> robot.setWantedState(RobotStates.DRIVE)));
    driver_controller_.a().onTrue(Commands.runOnce(() -> ShooterSubsystem.getInstance().simulateBallLaunch()));`,
			"InstantCommand and a Trigger variable": `var shoot = driver_controller_.rightBumper();
    shoot.onTrue(new edu.wpi.first.wpilibj2.command.InstantCommand(() -> robot.setWantedState(RobotStates.SHOOT)));
    shoot.onFalse(new edu.wpi.first.wpilibj2.command.InstantCommand(() -> robot.setWantedState(RobotStates.DRIVE)));
    driver_controller_.a().onTrue(new edu.wpi.first.wpilibj2.command.InstantCommand(() -> ShooterSubsystem.getInstance().simulateBallLaunch()));`,
			"runEnd with a method reference": `driver_controller_.rightBumper().whileTrue(Commands.runEnd(
        () -> robot.setWantedState(RobotStates.SHOOT),
        () -> robot.setWantedState(RobotStates.DRIVE)));
    ShooterSubsystem shooter = ShooterSubsystem.getInstance();
    driver_controller_.a().onTrue(Commands.runOnce(shooter::simulateBallLaunch));`,
		};
		for (const [what, bindings] of Object.entries(right)) {
			const result = await withBindings(bindings);
			expect({ what, code: result.exitCode, text: result.text }).toEqual({ what, code: 0, text: result.text });
		}
		// and switching on this.system_state_
		const otherSwitch = await withBindings(
			`driver_controller_.rightBumper().whileTrue(Commands.startEnd(
        () -> robot.setWantedState(RobotStates.SHOOT), () -> robot.setWantedState(RobotStates.DRIVE)));
    driver_controller_.a().onTrue(Commands.runOnce(() -> ShooterSubsystem.getInstance().simulateBallLaunch()));`,
			(rc) => rc.replace(/switch \(system_state_\)/, "switch (this.system_state_)"),
		);
		expect(otherSwitch.exitCode, otherSwitch.text).toBe(0);
	}, 60_000);

	test("robot-states still fails a binding that is missing a piece", async () => {
		const A = "driver_controller_.a().onTrue(Commands.runOnce(() -> ShooterSubsystem.getInstance().simulateBallLaunch()));";
		const wrong: Record<string, [string, string]> = {
			"never goes back to DRIVE": [
				`driver_controller_.rightBumper().onTrue(Commands.runOnce(() -> robot.setWantedState(RobotStates.SHOOT)));\n    ${A}`,
				"DRIVE",
			],
			"asks for the wrong state": [
				`driver_controller_.rightBumper().whileTrue(Commands.startEnd(
        () -> robot.setWantedState(RobotStates.IDLE), () -> robot.setWantedState(RobotStates.DRIVE)));\n    ${A}`,
				"SHOOT",
			],
			"no right bumper (left one instead)": [
				`driver_controller_.leftBumper().whileTrue(Commands.startEnd(
        () -> robot.setWantedState(RobotStates.SHOOT), () -> robot.setWantedState(RobotStates.DRIVE)));\n    ${A}`,
				"right bumper",
			],
			"no launch on A": [
				`driver_controller_.rightBumper().whileTrue(Commands.startEnd(
        () -> robot.setWantedState(RobotStates.SHOOT), () -> robot.setWantedState(RobotStates.DRIVE)));`,
				"A button",
			],
			"A binding commented out": [
				`driver_controller_.rightBumper().whileTrue(Commands.startEnd(
        () -> robot.setWantedState(RobotStates.SHOOT), () -> robot.setWantedState(RobotStates.DRIVE)));
    // ${A}`,
				"A button",
			],
		};
		for (const [what, [bindings, says]] of Object.entries(wrong)) {
			const result = await withBindings(bindings);
			expect(result.exitCode, what).not.toBe(0);
			expect(result.text, what).toContain(says);
		}
	}, 60_000);
});

// Compiling needs Gradle and the offline dependency cache (MWLib, WPILib), so it only runs when
// asked: LESSON_GRADLE=1 bun test lessons/robot-state-machines
describe.skipIf(!hasJdk || !process.env.LESSON_GRADLE)("robot-state-machines compiles", () => {
	for (const solution of [false, true]) {
		test(`${solution ? "solution" : "starter"} compiles`, async () => {
			const project = await L.makeProject();
			try {
				// The solution here is flat files, laid over the starter where each belongs.
				if (solution) {
					await L.applySolution(project, [
						"OI.java",
						"RobotContainer.java",
						"subsystems/shooter/ShooterConstants.java",
						"subsystems/shooter/ShooterSubsystem.java",
					]);
				}
				const result = run(project, ["./gradlew", "compileJava", "--offline", "-Pskip-inspector-wrapper"]);
				expect(result.text).toContain("BUILD SUCCESSFUL");
			} finally {
				await rm(project, { recursive: true, force: true });
			}
		}, 300_000);
	}
});
