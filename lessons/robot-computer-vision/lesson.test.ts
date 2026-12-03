// robot-computer-vision: every script checkpoint fails against the untouched starter and passes against
// the reference solution (laid over project/ like robot-autonomous's), and breaks again when a part of
// the solution is taken away. (The nt4-value checkpoints need a running simulator, so they are not
// covered here; they read the "Check/..." topics that the provided LocalizationChecks.java and
// AimChecks.java publish.) It also checks the PhotonLib vendordep the vision simulator needs is there.
import { describe, expect, test } from "bun:test";
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { cp, mkdtemp, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { hasJdk, lessonKit, ROBOT_SRC, run } from "../../common/tests/lesson-kit";

const L = lessonKit(import.meta.url);
const LOCALIZATION = "subsystems/localization/LocalizationSubsystem.java";

describe("robot-computer-vision", () => {
	test("the starter has the vision TODO and the solution fills it in", async () => {
		const starter = readFileSync(join(L.dir, "project", ROBOT_SRC, LOCALIZATION), "utf8");
		expect(starter).toContain("TODO");
		expect(starter).not.toContain(".addVisionMeasurement(");

		const project = await L.makeProject();
		try {
			await L.overlaySolution(project);
			const solved = readFileSync(join(project, ROBOT_SRC, LOCALIZATION), "utf8");
			expect(solved).toContain("pose_estimator_.addVisionMeasurement(");
			expect(solved).not.toContain("TODO");
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	});

	test("the project carries the PhotonLib vendordep and the pinned MWLib", () => {
		const photon = JSON.parse(readFileSync(join(L.dir, "project", "vendordeps", "photonlib.json"), "utf8"));
		expect(photon.name).toBe("photonlib");
		expect(photon.version).toBe("v2026.2.2");
		const gradle = readFileSync(join(L.dir, "project", "build.gradle"), "utf8");
		expect(gradle).toContain("mw-lib-java:27.0.0");
	});

	test("the provided pieces the next chunks build on exist", () => {
		for (const file of [
			"FieldTargets.java",
			"subsystems/localization/LocalizationConstants.java",
			"subsystems/simulation/SimulationSubsystem.java",
			"vision/VisionConstants.java",
		]) {
			expect(existsSync(join(L.dir, "project", ROBOT_SRC, file)), file).toBe(true);
		}
	});
});

const AIM_FILES = [
	"subsystems/drive/DrivetrainConstants.java",
	"subsystems/drive/DrivetrainSubsystem.java",
	"RobotContainer.java",
];

/** A copy of the project with the whole solution laid over it, then `change` applied. */
async function solved(change: (project: string) => Promise<void> | void = () => {}): Promise<string> {
	const project = await L.makeProject();
	await L.overlaySolution(project);
	await change(project);
	return project;
}
const edit = (project: string, file: string, change: (text: string) => string) => {
	const path = join(project, ROBOT_SRC, file);
	writeFileSync(path, change(readFileSync(path, "utf8")));
};

describe.skipIf(!hasJdk)("robot-computer-vision script checkpoints", () => {
	test("vision-added and aim-state-written fail fresh, pass once solved", async () => {
		await L.roundTrip(["vision-added", "aim-state-written"]);
	}, 30_000);

	test("aim-state-written needs every part, not just the enum", async () => {
		for (const missing of AIM_FILES) {
			const project = await solved(() => {});
			try {
				// put the starter version of one file back
				await cp(join(L.dir, "project", ROBOT_SRC, missing), join(project, ROBOT_SRC, missing));
				expect(L.verify(project, "aim-state-written").exitCode, `without ${missing}`).not.toBe(0);
			} finally {
				await rm(project, { recursive: true, force: true });
			}
		}
	}, 30_000);

	test("aim-state-written doesn't judge how isAimed() is written (aim-knows-when-aimed runs it)", async () => {
		const project = await solved();
		try {
			edit(project, "subsystems/drive/DrivetrainSubsystem.java", (t) =>
				t.replace(
					/public boolean isAimed\(\) \{[\s\S]*?\n  \}/,
					`public boolean isAimed() {
    if (Math.abs(getAimErrorRadians()) < DrivetrainConstants.AIM_TOLERANCE_RAD) {
      if (Math.abs(drive_.getAngularSpeed()) < 0.15) {
        return true;
      }
    }
    return false;
  }`,
				),
			);
			expect(readFileSync(join(project, ROBOT_SRC, "subsystems/drive/DrivetrainSubsystem.java"), "utf8")).toContain(
				"      if (Math.abs(drive_.getAngularSpeed()) < 0.15) {",
			);
			expect(L.verify(project, "aim-state-written").exitCode).toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("aim-state-written wants the estimate, not the simulator's true pose", async () => {
		const project = await solved();
		try {
			edit(project, "subsystems/drive/DrivetrainSubsystem.java", (t) =>
				t.replace("getPose().getTranslation()).getAngle()", "getTruePose().getTranslation()).getAngle()"),
			);
			expect(L.verify(project, "aim-state-written").exitCode).not.toBe(0);
		} finally {
			await rm(project, { recursive: true, force: true });
		}
	}, 30_000);

	test("vision-added wants a real call with the picture's time and standard deviations", async () => {
		const LOC = "subsystems/localization/LocalizationSubsystem.java";
		const call = /pose_estimator_\.addVisionMeasurement\([^;]*;/;
		const wrong: Record<string, (t: string) => string> = {
			"commented out (line comments)": (t) => t.replace(call, (m) => m.split("\n").map((l) => `// ${l}`).join("\n")),
			"commented out (block comment lines)": (t) => t.replace(call, (m) => `/*\n * ${m.split("\n").join("\n * ")}\n */`),
			"mentioned only in a trailing comment": (t) => t.replace(call, "// pose_estimator_.addVisionMeasurement(a, b, c);"),
			"the time now instead of the picture's": (t) => t.replace("solution.timestamp.getSeconds()", "Timer.getFPGATimestamp()"),
			"no standard deviations": (t) =>
				t.replace(call, "pose_estimator_.addVisionMeasurement(solution.pose, solution.timestamp.getSeconds());"),
		};
		for (const [what, change] of Object.entries(wrong)) {
			const project = await solved();
			try {
				edit(project, LOC, change);
				expect(L.verify(project, "vision-added").exitCode, what).not.toBe(0);
			} finally {
				await rm(project, { recursive: true, force: true });
			}
		}
		// Any correct way of writing it passes. (Whether the numbers help is estimate-accurate's job.)
		const right: Record<string, (t: string) => string> = {
			"one line": (t) =>
				t.replace(call, "pose_estimator_.addVisionMeasurement(solution.pose, solution.timestamp.getSeconds(), VecBuilder.fill(0.1, 0.1, 0.1)); // fine"),
			"standard deviations in a variable first": (t) =>
				t.replace(
					call,
					`double xy = LocalizationConstants.VISION_XY_STD_METERS * (1 + tag_distance * tag_distance);
      var stds = VecBuilder.fill(xy, xy, LocalizationConstants.VISION_HEADING_STD_RADIANS * tag_distance * tag_distance);
      pose_estimator_.addVisionMeasurement(solution.pose, solution.timestamp.getSeconds(), stds);`,
				),
			"the picture's time in a variable first": (t) =>
				t.replace(
					call,
					`double picture_time = solution.timestamp.getSeconds();
      Pose2d seen = solution.pose;
      pose_estimator_.addVisionMeasurement(seen, picture_time, VecBuilder.fill(
          LocalizationConstants.VISION_XY_STD_METERS * distance_squared,
          LocalizationConstants.VISION_XY_STD_METERS * distance_squared,
          LocalizationConstants.VISION_HEADING_STD_RADIANS * distance_squared));`,
				),
		};
		for (const [what, change] of Object.entries(right)) {
			const project = await solved();
			try {
				edit(project, LOC, change);
				const result = L.verify(project, "vision-added");
				expect(result.exitCode, `${what}: ${result.text}`).toBe(0);
			} finally {
				await rm(project, { recursive: true, force: true });
			}
		}
	}, 60_000);

	test("aim-state-written accepts other correct ways of writing the aim", async () => {
		const DRIVE = "subsystems/drive/DrivetrainSubsystem.java";
		// (Only the verify script reads these, so a converted case can sit in a colon switch here.)
		const right: Record<string, [string, (t: string) => string]> = {
			"arrow switch in RobotContainer": [
				"RobotContainer.java",
				(t) =>
					t.replace(
						/case AIM:\s*drive_\.setWantedState\(DriveStates\.AIM\);\s*shooter_\.setWantedState\(ShooterStates\.IDLE\);\s*break;/,
						"case AIM -> drive_.setWantedState(DriveStates.AIM);",
					),
			],
			"arrow case in the drivetrain": [DRIVE, (t) => t.replace("case AIM:", "case AIM ->").replace(/drive_\.arcadeDrive\(0\.0, aim_turn_\);\s*break;/, "drive_.arcadeDrive(0.0, aim_turn_);")],
			"getAngleToGoal in two statements": [
				DRIVE,
				(t) =>
					t.replace(
						"return FieldTargets.GOAL.getTranslation().minus(getPose().getTranslation()).getAngle();",
						"Translation2d goal = FieldTargets.GOAL.getTranslation();\n    return goal.minus(getPose().getTranslation()).getAngle();",
					),
			],
			"getAngleToGoal with Math.atan2": [
				DRIVE,
				(t) =>
					t.replace(
						"return FieldTargets.GOAL.getTranslation().minus(getPose().getTranslation()).getAngle();",
						"return new Rotation2d(Math.atan2(FieldTargets.GOAL.getY() - getPose().getY(), FieldTargets.GOAL.getX() - getPose().getX()));",
					),
			],
			"a wrapped error instead of continuous input": [
				DRIVE,
				(t) =>
					t
						.replace("aim_pid_.enableContinuousInput(-Math.PI, Math.PI);", "")
						.replace(
							/-aim_pid_\.calculate\(\s*getPose\(\)\.getRotation\(\)\.getRadians\(\), getAngleToGoal\(\)\.getRadians\(\)\)/,
							"aim_pid_.calculate(getAimErrorRadians(), 0.0)",
						),
			],
		};
		for (const [what, [file, change]] of Object.entries(right)) {
			const project = await solved();
			try {
				const before = readFileSync(join(project, ROBOT_SRC, file), "utf8");
				edit(project, file, change);
				expect(readFileSync(join(project, ROBOT_SRC, file), "utf8"), `${what}: the edit applied`).not.toBe(before);
				const result = L.verify(project, "aim-state-written");
				expect(result.exitCode, `${what}: ${result.text}`).toBe(0);
			} finally {
				await rm(project, { recursive: true, force: true });
			}
		}
		const wrong: Record<string, [string, (t: string) => string]> = {
			"no continuous input and an unwrapped error": [DRIVE, (t) => t.replace("aim_pid_.enableContinuousInput(-Math.PI, Math.PI);", "")],
			"gains typed in instead of AIM_KD": [DRIVE, (t) => t.replace("DrivetrainConstants.AIM_KD", "0.0")],
			"RobotContainer never asks for DriveStates.AIM": ["RobotContainer.java", (t) => t.replace("drive_.setWantedState(DriveStates.AIM);", "")],
		};
		for (const [what, [file, change]] of Object.entries(wrong)) {
			const project = await solved();
			try {
				edit(project, file, change);
				expect(L.verify(project, "aim-state-written").exitCode, what).not.toBe(0);
			} finally {
				await rm(project, { recursive: true, force: true });
			}
		}
	}, 60_000);
});

// aim-angle-to-goal runs getAngleToGoal() in the robot (lesson/AimChecks.java) and compares it with
// atan2 from the pose estimate. That needs a simulator, so here the same comparison runs on just the
// method: it is copied into a small class whose getPose() returns chosen poses, compiled against the
// real WPILib math jars, and checked from spots all over the field.
const MAVEN = join(homedir(), "wpilib/2026/maven");
const JARS = [
	"edu/wpi/first/wpimath/wpimath-java/2026.2.1/wpimath-java-2026.2.1.jar",
	"edu/wpi/first/wpiutil/wpiutil-java/2026.2.1/wpiutil-java-2026.2.1.jar",
	"edu/wpi/first/wpiunits/wpiunits-java/2026.2.1/wpiunits-java-2026.2.1.jar",
	"us/hebi/quickbuf/quickbuf-runtime/1.4/quickbuf-runtime-1.4.jar",
	"org/ejml/ejml-core/0.44.0/ejml-core-0.44.0.jar",
	"org/ejml/ejml-simple/0.44.0/ejml-simple-0.44.0.jar",
	"org/ejml/ejml-ddense/0.44.0/ejml-ddense-0.44.0.jar",
].map((j) => join(MAVEN, j));
const hasMathJars = JARS.every((j) => existsSync(j));

/** The worst gap, in radians, between getAngleToGoal() and the true direction, as AimChecks measures it. */
async function angleToGoalWorstOff(drivetrainSource: string): Promise<number> {
	const method = drivetrainSource.match(/public Rotation2d getAngleToGoal\(\) \{[\s\S]*?\n  \}/);
	if (!method) throw new Error("getAngleToGoal() not found");
	const dir = await mkdtemp(join(tmpdir(), "cv-angle-"));
	try {
		const pkg = join(dir, "src/frc/robot/subsystems/drive");
		mkdirSync(pkg, { recursive: true });
		mkdirSync(join(dir, "src/frc/robot"), { recursive: true });
		writeFileSync(join(dir, "src/frc/robot/FieldTargets.java"), readFileSync(join(L.dir, "project", ROBOT_SRC, "FieldTargets.java"), "utf8"));
		writeFileSync(
			join(pkg, "AngleProbe.java"),
			`package frc.robot.subsystems.drive;
import edu.wpi.first.math.MathUtil;
import edu.wpi.first.math.geometry.*;
import frc.robot.FieldTargets;
public class AngleProbe {
  private Pose2d pose_;
  public Pose2d getPose() { return pose_; }
  ${method[0]}
  public static void main(String[] args) {
    AngleProbe p = new AngleProbe();
    double worst = 0.0;
    double[][] spots = {{1.5, 1.5}, {1.0, 3.0}, {6.0, 2.0}, {2.0, 6.0}, {7.0, 7.0}, {8.0, 4.0}, {4.0, 1.0}, {0.5, 7.5}};
    for (double[] s : spots) {
      p.pose_ = new Pose2d(s[0], s[1], new Rotation2d(0.3));
      Translation2d toGoal = FieldTargets.GOAL.getTranslation().minus(p.pose_.getTranslation());
      double expected = Math.atan2(toGoal.getY(), toGoal.getX());
      worst = Math.max(worst, Math.abs(MathUtil.angleModulus(p.getAngleToGoal().getRadians() - expected)));
    }
    System.out.println(worst);
  }
}
`,
		);
		const cp = JARS.join(":");
		const javac = run(dir, ["javac", "-d", "out", "-cp", cp, "src/frc/robot/FieldTargets.java", "src/frc/robot/subsystems/drive/AngleProbe.java"]);
		if (javac.exitCode !== 0) throw new Error(javac.text);
		const java = run(dir, ["java", "-cp", `out:${cp}`, "frc.robot.subsystems.drive.AngleProbe"]);
		if (java.exitCode !== 0) throw new Error(java.text);
		return Number.parseFloat(java.text.trim());
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}

describe.skipIf(!hasJdk || !hasMathJars)("robot-computer-vision getAngleToGoal() behaviour (what aim-angle-to-goal checks)", () => {
	const MATCH_RAD = 0.02; // AimChecks.ANGLE_MATCH_RAD
	const solvedDrive = () => readFileSync(join(L.dir, "solution", ROBOT_SRC, "subsystems/drive/DrivetrainSubsystem.java"), "utf8");
	const SOLUTION_LINE = "return FieldTargets.GOAL.getTranslation().minus(getPose().getTranslation()).getAngle();";
	const withBody = (body: string) => solvedDrive().replace(SOLUTION_LINE, body);

	test("AimChecks uses the same tolerance as this test", () => {
		expect(readFileSync(join(L.dir, "project/src/main/java/lesson/AimChecks.java"), "utf8")).toContain(`ANGLE_MATCH_RAD = ${MATCH_RAD};`);
	});

	test("the starter fails and the solution passes", async () => {
		const starter = readFileSync(join(L.dir, "project", ROBOT_SRC, "subsystems/drive/DrivetrainSubsystem.java"), "utf8");
		expect(await angleToGoalWorstOff(starter)).toBeGreaterThan(MATCH_RAD);
		expect(solvedDrive()).toContain(SOLUTION_LINE);
		expect(await angleToGoalWorstOff(solvedDrive())).toBeLessThan(MATCH_RAD);
	}, 60_000);

	test("other correct ways pass", async () => {
		for (const body of [
			"Translation2d goal = FieldTargets.GOAL.getTranslation();\n    return goal.minus(getPose().getTranslation()).getAngle();",
			"return new Rotation2d(Math.atan2(FieldTargets.GOAL.getY() - getPose().getY(), FieldTargets.GOAL.getX() - getPose().getX()));",
			"Translation2d arrow = FieldTargets.GOAL.getTranslation().minus(getPose().getTranslation());\n    return new Rotation2d(arrow.getX(), arrow.getY());",
		]) {
			expect(await angleToGoalWorstOff(withBody(body)), body).toBeLessThan(MATCH_RAD);
		}
	}, 60_000);

	test("wrong ones fail", async () => {
		for (const body of [
			// backwards: robot minus goal
			"return getPose().getTranslation().minus(FieldTargets.GOAL.getTranslation()).getAngle();",
			// atan2 with x and y swapped (right only on the diagonal through the start spot)
			"return new Rotation2d(Math.atan2(FieldTargets.GOAL.getX() - getPose().getX(), FieldTargets.GOAL.getY() - getPose().getY()));",
			// the goal's own angle, not the direction to it
			"return FieldTargets.GOAL.getTranslation().getAngle();",
		]) {
			expect(await angleToGoalWorstOff(withBody(body)), body).toBeGreaterThan(MATCH_RAD);
		}
	}, 60_000);
});

describe("robot-computer-vision checkpoint list", () => {
	test("is the final set, in order", () => {
		const lesson = JSON.parse(readFileSync(join(L.dir, "lesson.json"), "utf8")) as {
			checkpoints: { id: string; verifier: { type: string; topic?: string } }[];
		};
		expect(lesson.checkpoints.map((c) => c.id)).toEqual([
			"vision-added",
			"estimate-accurate",
			"aim-state-written",
			"aim-angle-to-goal",
			"aim-converges",
			"aim-knows-when-aimed",
			"aim-no-overshoot",
			"challenge-knocked-off",
		]);
		const topics = lesson.checkpoints.filter((c) => c.verifier.type === "nt4-value").map((c) => c.verifier.topic);
		expect(topics).toEqual([
			"/AdvantageKit/RealOutputs/Check/Localization/Accurate",
			"/AdvantageKit/RealOutputs/Check/Aim/AngleToGoal",
			"/AdvantageKit/RealOutputs/Check/Aim/Settled",
			"/AdvantageKit/RealOutputs/Check/Aim/IsAimed",
			"/AdvantageKit/RealOutputs/Check/Aim/OvershootRad",
			"/AdvantageKit/RealOutputs/Check/Challenge/KnockedOff",
		]);
	});

	test("the checks the nt4-value checkpoints read are published by the provided lesson/ code", () => {
		const src = (f: string) => readFileSync(join(L.dir, "project", "src/main/java/lesson", f), "utf8");
		expect(src("LocalizationChecks.java")).toContain('"Check/Localization/Accurate"');
		expect(src("AimChecks.java")).toContain('"Check/Aim/Settled"');
		expect(src("AimChecks.java")).toContain('"Check/Aim/OvershootRad"');
		expect(src("AimChecks.java")).toContain('"Check/Aim/IsAimed"');
		expect(src("AimChecks.java")).toContain('"Check/Aim/AngleToGoal"');
		const checks = src("Checks.java");
		expect(checks).toContain("localization.update()");
		expect(checks).toContain("aim.update()");
	});

	test("the solution overlay only adds files that exist in the starter", () => {
		for (const file of [
			...AIM_FILES,
			"subsystems/localization/LocalizationSubsystem.java",
			"subsystems/localization/LocalizationConstants.java",
		]) {
			expect(existsSync(join(L.dir, "solution", ROBOT_SRC, file)), `solution/${file}`).toBe(true);
			expect(existsSync(join(L.dir, "project", ROBOT_SRC, file)), `project/${file}`).toBe(true);
		}
	});
});

// Compiling needs Gradle and the offline dependency cache (MWLib, PhotonLib, WPILib), so it only
// runs when asked: LESSON_GRADLE=1 bun test lessons/robot-computer-vision
describe.skipIf(!hasJdk || !process.env.LESSON_GRADLE)("robot-computer-vision compiles", () => {
	for (const solution of [false, true]) {
		test(`${solution ? "solution" : "starter"} compiles`, async () => {
			const project = await L.makeProject();
			try {
				if (solution) await L.overlaySolution(project);
				const result = run(project, ["./gradlew", "compileJava", "--offline", "-Pskip-inspector-wrapper"]);
				expect(result.text).toContain("BUILD SUCCESSFUL");
			} finally {
				await rm(project, { recursive: true, force: true });
			}
		}, 300_000);
	}
});
