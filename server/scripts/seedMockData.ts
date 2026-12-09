import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import User from "../models/User";
import Project from "../models/Project";
import Task from "../models/Task";
import { rollupParentProgress } from "../services/subtaskRollup.js";

dotenv.config();

const MONGO_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/tasks-db";

type Priority = "Low" | "Medium" | "High";
type TaskStatus = "Pending" | "In Progress" | "In Review" | "Completed";
type ProjectStatus = "Planned" | "Active" | "Paused" | "Completed" | "Archived";

interface ChecklistItem {
  text: string;
  isCompleted: boolean;
}

interface SubtaskSeed {
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  assigneeIndex: number;
  sortOrder: number;
  dueDaysFromNow: number;
  checklist: ChecklistItem[];
  tags?: string[];
}

interface TaskSeed {
  title: string;
  description: string;
  priority: Priority;
  status: TaskStatus;
  projectIndex: number;
  assigneeIndex: number;
  creatorIndex: number;
  dueDaysFromNow: number;
  tags: string[];
  category: string;
  checklist: ChecklistItem[];
  subtasks: SubtaskSeed[];
}

interface ProjectSeed {
  name: string;
  description: string;
  ownerIndex: number;
  status: ProjectStatus;
  startDaysAgo: number;
  targetDaysFromNow: number;
  tasks: TaskSeed[];
}

async function hashPassword(password: string) {
  return bcrypt.hash(password, 10);
}

function daysFromNow(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

function checklistProgress(checklist: ChecklistItem[]) {
  if (checklist.length === 0) return 0;
  const completed = checklist.filter((item) => item.isCompleted).length;
  return Math.round((completed / checklist.length) * 100);
}

const PROJECT_SEEDS: ProjectSeed[] = [
  {
    name: "Mobile App Redesign",
    description: "Modernize the mobile experience with refreshed UI and improved navigation.",
    ownerIndex: 0,
    status: "Active",
    startDaysAgo: 45,
    targetDaysFromNow: 90,
    tasks: [
      {
        title: "Redesign onboarding flow",
        description: "Streamline first-run experience with fewer steps and clearer value props.",
        priority: "High",
        status: "In Progress",
        projectIndex: 0,
        assigneeIndex: 2,
        creatorIndex: 0,
        dueDaysFromNow: 21,
        tags: ["mobile", "ux", "onboarding"],
        category: "Product",
        checklist: [
          { text: "Audit current onboarding funnel", isCompleted: true },
          { text: "Define success metrics", isCompleted: true },
          { text: "Ship updated flow to staging", isCompleted: false },
        ],
        subtasks: [
          {
            title: "Map current onboarding screens",
            description: "Document every screen, drop-off point, and required input.",
            priority: "Medium",
            status: "Completed",
            assigneeIndex: 2,
            sortOrder: 0,
            dueDaysFromNow: -7,
            checklist: [
              { text: "Capture screenshots", isCompleted: true },
              { text: "Note analytics drop-offs", isCompleted: true },
              { text: "Share findings doc", isCompleted: true },
            ],
          },
          {
            title: "Design welcome carousel",
            description: "Create three-slide intro highlighting core product benefits.",
            priority: "High",
            status: "In Progress",
            assigneeIndex: 2,
            sortOrder: 1,
            dueDaysFromNow: 7,
            checklist: [
              { text: "Draft copy variants", isCompleted: true },
              { text: "Build Figma prototype", isCompleted: true },
              { text: "Run design critique", isCompleted: false },
            ],
            tags: ["design"],
          },
          {
            title: "Implement onboarding in React Native",
            description: "Wire up navigation, analytics events, and skip logic.",
            priority: "High",
            status: "Pending",
            assigneeIndex: 1,
            sortOrder: 2,
            dueDaysFromNow: 18,
            checklist: [
              { text: "Create screen components", isCompleted: false },
              { text: "Hook up navigation stack", isCompleted: false },
              { text: "Add analytics tracking", isCompleted: false },
            ],
            tags: ["engineering"],
          },
        ],
      },
      {
        title: "Build dark mode theme",
        description: "Add system-aware dark theme across all primary app surfaces.",
        priority: "Medium",
        status: "In Review",
        projectIndex: 0,
        assigneeIndex: 1,
        creatorIndex: 3,
        dueDaysFromNow: 14,
        tags: ["mobile", "theming"],
        category: "Engineering",
        checklist: [
          { text: "Define color tokens", isCompleted: true },
          { text: "Update shared components", isCompleted: true },
          { text: "QA on iOS and Android", isCompleted: false },
        ],
        subtasks: [
          {
            title: "Create design tokens",
            description: "Establish light/dark palettes and spacing tokens in the design system.",
            priority: "Medium",
            status: "Completed",
            assigneeIndex: 2,
            sortOrder: 0,
            dueDaysFromNow: -3,
            checklist: [
              { text: "Primary palette", isCompleted: true },
              { text: "Surface & border tokens", isCompleted: true },
            ],
          },
          {
            title: "Apply theme to navigation shell",
            description: "Update tab bar, headers, and modal surfaces for dark mode.",
            priority: "Medium",
            status: "In Review",
            assigneeIndex: 1,
            sortOrder: 1,
            dueDaysFromNow: 5,
            checklist: [
              { text: "Tab bar styles", isCompleted: true },
              { text: "Header & modal styles", isCompleted: true },
              { text: "Fix contrast issues", isCompleted: false },
            ],
          },
        ],
      },
    ],
  },
  {
    name: "API Platform",
    description: "Improve API reliability, observability, and developer experience.",
    ownerIndex: 1,
    status: "Active",
    startDaysAgo: 30,
    targetDaysFromNow: 60,
    tasks: [
      {
        title: "Reduce API p95 latency",
        description: "Profile hot paths and optimize the slowest endpoints under load.",
        priority: "High",
        status: "In Progress",
        projectIndex: 1,
        assigneeIndex: 1,
        creatorIndex: 0,
        dueDaysFromNow: 28,
        tags: ["backend", "performance"],
        category: "Engineering",
        checklist: [
          { text: "Baseline current p95 metrics", isCompleted: true },
          { text: "Identify top 5 slow endpoints", isCompleted: true },
          { text: "Deploy optimizations to production", isCompleted: false },
        ],
        subtasks: [
          {
            title: "Add APM dashboards",
            description: "Instrument endpoints and build latency dashboards per route.",
            priority: "Medium",
            status: "Completed",
            assigneeIndex: 1,
            sortOrder: 0,
            dueDaysFromNow: -5,
            checklist: [
              { text: "Install APM agent", isCompleted: true },
              { text: "Create latency dashboard", isCompleted: true },
            ],
          },
          {
            title: "Optimize task list query",
            description: "Reduce N+1 queries and add compound indexes for task filters.",
            priority: "High",
            status: "In Progress",
            assigneeIndex: 1,
            sortOrder: 1,
            dueDaysFromNow: 10,
            checklist: [
              { text: "Profile MongoDB queries", isCompleted: true },
              { text: "Add compound indexes", isCompleted: true },
              { text: "Benchmark before/after", isCompleted: false },
            ],
          },
          {
            title: "Load test critical endpoints",
            description: "Run k6 load tests against staging and document throughput limits.",
            priority: "Medium",
            status: "Pending",
            assigneeIndex: 4,
            sortOrder: 2,
            dueDaysFromNow: 20,
            checklist: [
              { text: "Write k6 scripts", isCompleted: false },
              { text: "Run 500 RPS test", isCompleted: false },
              { text: "File performance report", isCompleted: false },
            ],
            tags: ["qa"],
          },
        ],
      },
      {
        title: "Publish public API docs",
        description: "Ship OpenAPI spec and interactive docs for third-party integrators.",
        priority: "Medium",
        status: "Pending",
        projectIndex: 1,
        assigneeIndex: 3,
        creatorIndex: 1,
        dueDaysFromNow: 35,
        tags: ["docs", "api"],
        category: "Developer Experience",
        checklist: [
          { text: "Audit existing endpoints", isCompleted: false },
          { text: "Generate OpenAPI spec", isCompleted: false },
          { text: "Publish docs site", isCompleted: false },
        ],
        subtasks: [
          {
            title: "Document auth flows",
            description: "Cover API keys, OAuth, and org-scoped access patterns.",
            priority: "Medium",
            status: "Pending",
            assigneeIndex: 3,
            sortOrder: 0,
            dueDaysFromNow: 25,
            checklist: [
              { text: "API key guide", isCompleted: false },
              { text: "OAuth sequence diagram", isCompleted: false },
            ],
          },
          {
            title: "Add code samples",
            description: "Provide curl, Node, and Python examples for common operations.",
            priority: "Low",
            status: "Pending",
            assigneeIndex: 1,
            sortOrder: 1,
            dueDaysFromNow: 30,
            checklist: [
              { text: "Task CRUD examples", isCompleted: false },
              { text: "Webhook setup guide", isCompleted: false },
            ],
          },
        ],
      },
    ],
  },
  {
    name: "Q3 Marketing Launch",
    description: "Plan and execute the Q3 product launch campaign across channels.",
    ownerIndex: 3,
    status: "Planned",
    startDaysAgo: 0,
    targetDaysFromNow: 75,
    tasks: [
      {
        title: "Launch campaign landing page",
        description: "Build a conversion-focused landing page for the Q3 feature launch.",
        priority: "High",
        status: "In Progress",
        projectIndex: 2,
        assigneeIndex: 2,
        creatorIndex: 3,
        dueDaysFromNow: 40,
        tags: ["marketing", "web"],
        category: "Growth",
        checklist: [
          { text: "Finalize hero messaging", isCompleted: true },
          { text: "Design above-the-fold layout", isCompleted: false },
          { text: "Connect lead capture form", isCompleted: false },
        ],
        subtasks: [
          {
            title: "Write landing page copy",
            description: "Headline, subhead, feature bullets, and CTA for the launch page.",
            priority: "High",
            status: "In Progress",
            assigneeIndex: 3,
            sortOrder: 0,
            dueDaysFromNow: 14,
            checklist: [
              { text: "Draft headline options", isCompleted: true },
              { text: "Write feature section", isCompleted: true },
              { text: "Legal/compliance review", isCompleted: false },
            ],
          },
          {
            title: "Design responsive layout",
            description: "Mobile-first layout with social proof and feature comparison blocks.",
            priority: "Medium",
            status: "Pending",
            assigneeIndex: 2,
            sortOrder: 1,
            dueDaysFromNow: 21,
            checklist: [
              { text: "Wireframe mobile layout", isCompleted: false },
              { text: "Desktop breakpoint design", isCompleted: false },
            ],
          },
          {
            title: "Implement page in Webflow",
            description: "Build, test forms, and connect analytics pixels.",
            priority: "Medium",
            status: "Pending",
            assigneeIndex: 2,
            sortOrder: 2,
            dueDaysFromNow: 35,
            checklist: [
              { text: "Build page sections", isCompleted: false },
              { text: "Test form submissions", isCompleted: false },
              { text: "Add GA4 events", isCompleted: false },
            ],
          },
        ],
      },
      {
        title: "Prepare email nurture sequence",
        description: "Three-email drip campaign for waitlist users ahead of launch day.",
        priority: "Medium",
        status: "Pending",
        projectIndex: 2,
        assigneeIndex: 3,
        creatorIndex: 3,
        dueDaysFromNow: 50,
        tags: ["email", "marketing"],
        category: "Content",
        checklist: [
          { text: "Segment waitlist audience", isCompleted: false },
          { text: "Schedule send dates", isCompleted: false },
        ],
        subtasks: [
          {
            title: "Draft announcement email",
            description: "Launch-day email with feature highlights and signup CTA.",
            priority: "High",
            status: "Pending",
            assigneeIndex: 3,
            sortOrder: 0,
            dueDaysFromNow: 42,
            checklist: [
              { text: "Write subject line variants", isCompleted: false },
              { text: "Design email template", isCompleted: false },
            ],
          },
          {
            title: "Draft reminder email",
            description: "Follow-up for users who opened but did not convert.",
            priority: "Low",
            status: "Pending",
            assigneeIndex: 3,
            sortOrder: 1,
            dueDaysFromNow: 48,
            checklist: [
              { text: "Write reminder copy", isCompleted: false },
              { text: "Set up automation trigger", isCompleted: false },
            ],
          },
        ],
      },
    ],
  },
];

async function seedMockData() {
  try {
    console.log("Connecting to MongoDB...");
    await mongoose.connect(MONGO_URI);
    console.log("✓ Connected to MongoDB");

    console.log("\nClearing existing seed data...");
    await Promise.all([
      User.deleteMany({}),
      Project.deleteMany({}),
      Task.deleteMany({}),
    ]);
    console.log("✓ Cleared users, projects, and tasks");

    console.log("\nCreating users...");
    const users = await User.insertMany([
      {
        name: "Brie Wubet",
        email: "brwubet@gmail.com",
        password: await hashPassword("briewubet1192"),
        role: "Admin",
        weeklyCapacityHours: 40,
        profileImageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=brie",
      },
      {
        name: "Jane Developer",
        email: "jane@example.com",
        password: await hashPassword("password123"),
        role: "Member",
        weeklyCapacityHours: 40,
        profileImageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=jane",
      },
      {
        name: "Bob Designer",
        email: "bob@example.com",
        password: await hashPassword("password123"),
        role: "Member",
        weeklyCapacityHours: 40,
        profileImageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=bob",
      },
      {
        name: "Alice PM",
        email: "alice@example.com",
        password: await hashPassword("password123"),
        role: "Member",
        weeklyCapacityHours: 40,
        profileImageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=alice",
      },
      {
        name: "Charlie QA",
        email: "charlie@example.com",
        password: await hashPassword("password123"),
        role: "Member",
        weeklyCapacityHours: 40,
        profileImageUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=charlie",
      },
    ]);
    console.log(`✓ Created ${users.length} users`);

    console.log("\nCreating projects...");
    const projects = await Project.insertMany(
      PROJECT_SEEDS.map((seed) => ({
        name: seed.name,
        description: seed.description,
        ownerId: users[seed.ownerIndex]._id,
        status: seed.status,
        startDate: daysFromNow(-seed.startDaysAgo),
        targetDate: daysFromNow(seed.targetDaysFromNow),
      })),
    );
    console.log(`✓ Created ${projects.length} projects`);

    console.log("\nCreating tasks, subtasks, and checklists...");
    let parentTaskCount = 0;
    let subtaskCount = 0;
    let checklistItemCount = 0;

    for (let projectIndex = 0; projectIndex < PROJECT_SEEDS.length; projectIndex++) {
      const projectSeed = PROJECT_SEEDS[projectIndex];
      const project = projects[projectIndex];

      for (const taskSeed of projectSeed.tasks) {
        const parentChecklist = taskSeed.checklist;
        checklistItemCount += parentChecklist.length;

        const parentTask = await Task.create({
          title: taskSeed.title,
          description: taskSeed.description,
          priority: taskSeed.priority,
          status: taskSeed.status,
          dueDate: daysFromNow(taskSeed.dueDaysFromNow),
          startDate: daysFromNow(-7),
          projectId: project._id,
          tags: taskSeed.tags,
          category: taskSeed.category,
          impactScore: taskSeed.priority === "High" ? 9 : taskSeed.priority === "Medium" ? 6 : 4,
          effortHours: 8 + taskSeed.subtasks.length * 4,
          assignedTo: [users[taskSeed.assigneeIndex]._id],
          createdBy: users[taskSeed.creatorIndex]._id,
          attachments: [],
          todoCheckList: parentChecklist,
          progress: checklistProgress(parentChecklist),
        });
        parentTaskCount++;

        for (const subtaskSeed of taskSeed.subtasks) {
          const subChecklist = subtaskSeed.checklist;
          checklistItemCount += subChecklist.length;

          await Task.create({
            title: subtaskSeed.title,
            description: subtaskSeed.description,
            priority: subtaskSeed.priority,
            status: subtaskSeed.status,
            dueDate: daysFromNow(subtaskSeed.dueDaysFromNow),
            projectId: project._id,
            tags: subtaskSeed.tags ?? taskSeed.tags,
            category: taskSeed.category,
            impactScore: subtaskSeed.priority === "High" ? 8 : 5,
            effortHours: 4,
            assignedTo: [users[subtaskSeed.assigneeIndex]._id],
            createdBy: users[taskSeed.creatorIndex]._id,
            attachments: [],
            todoCheckList: subChecklist,
            progress: checklistProgress(subChecklist),
            parentTaskId: parentTask._id,
            sortOrder: subtaskSeed.sortOrder,
          });
          subtaskCount++;
        }

        if (taskSeed.subtasks.length > 0) {
          await rollupParentProgress(String(parentTask._id));
        }
      }
    }

    console.log(`✓ Created ${parentTaskCount} parent tasks`);
    console.log(`✓ Created ${subtaskCount} subtasks`);
    console.log(`✓ Created ${checklistItemCount} checklist items`);

    console.log("\n✅ Mock data seeding completed successfully!");
    console.log("\nCreated:");
    console.log(`  - ${users.length} users`);
    console.log(`  - ${projects.length} projects`);
    console.log(`  - ${parentTaskCount} parent tasks`);
    console.log(`  - ${subtaskCount} subtasks`);
    console.log(`  - ${checklistItemCount} checklist items`);
    console.log("\nLogin credentials:");
    console.log("  Admin: brwubet@gmail.com / briewubet1192");
    console.log("  Team:  *@example.com / password123");

    process.exit(0);
  } catch (error) {
    console.error("❌ Error seeding mock data:", error);
    process.exit(1);
  }
}

seedMockData();
