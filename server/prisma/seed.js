import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const PASSWORD = 'password123';

function daysFromNow(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function minutesAgo(minutes) {
  return new Date(Date.now() - minutes * 60 * 1000);
}

const USERS = {
  alice: { name: 'Alice Morgan', email: 'alice@example.com', avatarColor: '#0e6b5b', status: 'AVAILABLE' },
  ben: { name: 'Ben Okafor', email: 'ben@example.com', avatarColor: '#b4472e', status: 'BUSY' },
  carla: { name: 'Carla Reyes', email: 'carla@example.com', avatarColor: '#3f5bb5', status: 'AVAILABLE' },
  dev: { name: 'Dev Patel', email: 'dev@example.com', avatarColor: '#8a4fa3', status: 'AWAY' },
};

const PROJECTS = [
  {
    name: 'Website Relaunch',
    description: 'New marketing site with a refreshed brand, faster pages and a rebuilt pricing flow.',
    color: '#0e6b5b',
    owner: 'alice',
    members: ['ben', 'carla', 'dev'],
    columns: [
      {
        name: 'To Do',
        tasks: [
          {
            title: 'Write copy for the pricing page',
            description: 'Three tiers. Keep each feature list to five bullets at most.',
            priority: 'MEDIUM',
            due: 6,
            assignees: ['carla'],
          },
          {
            title: 'Set up redirects from old URLs',
            description: 'Export the current sitemap and map every indexed page to its new home.',
            priority: 'HIGH',
            due: 3,
            assignees: ['dev'],
          },
          { title: 'Choose an analytics provider', priority: 'LOW', assignees: [] },
        ],
      },
      {
        name: 'In Progress',
        tasks: [
          {
            title: 'Build the responsive navigation',
            description: 'Collapses to a drawer below 768px. Must be fully keyboard accessible.',
            priority: 'HIGH',
            due: 1,
            assignees: ['ben'],
            comments: [
              { author: 'alice', body: '@Ben how is the drawer animation looking on Safari?', ago: 190 },
              { author: 'ben', body: 'Smooth now. There was a transform bug, but it is fixed on the branch.', ago: 150 },
            ],
          },
          {
            title: 'Homepage hero illustrations',
            priority: 'MEDIUM',
            due: -1,
            assignees: ['carla', 'alice'],
          },
        ],
      },
      {
        name: 'Review',
        tasks: [
          {
            title: 'Accessibility audit of the checkout',
            description: 'Run axe and a full screen-reader pass.',
            priority: 'HIGH',
            due: 2,
            assignees: ['dev', 'ben'],
            comments: [{ author: 'dev', body: 'Two contrast failures remain. @Carla can you check the button colours?', ago: 75 }],
          },
        ],
      },
      {
        name: 'Done',
        isDone: true,
        tasks: [
          { title: 'Agree on the new brand palette', priority: 'MEDIUM', assignees: ['carla'] },
          { title: 'Migrate hosting to the new provider', priority: 'HIGH', assignees: ['dev'] },
        ],
      },
    ],
  },
  {
    name: 'Mobile App Beta',
    description: 'Get the iOS and Android builds in front of our first 200 testers.',
    color: '#3f5bb5',
    owner: 'ben',
    members: ['alice', 'dev'],
    columns: [
      {
        name: 'Backlog',
        tasks: [
          { title: 'Offline mode for saved items', priority: 'LOW', assignees: [] },
          { title: 'Push notification preferences', priority: 'MEDIUM', due: 14, assignees: ['dev'] },
        ],
      },
      {
        name: 'In Progress',
        tasks: [
          {
            title: 'Fix crash on Android 14 launch',
            description: 'Stack trace is in the crash reporter. Looks like a null context during splash.',
            priority: 'HIGH',
            due: 0,
            assignees: ['alice'],
          },
        ],
      },
      { name: 'Testing', tasks: [{ title: 'Sign-in with passkeys', priority: 'MEDIUM', due: 5, assignees: ['ben'] }] },
      {
        name: 'Shipped',
        isDone: true,
        tasks: [{ title: 'TestFlight build pipeline', priority: 'MEDIUM', assignees: ['ben'] }],
      },
    ],
  },
  {
    name: 'Q1 Team Offsite',
    description: 'Three days, one venue, no laptops at dinner.',
    color: '#b4472e',
    owner: 'carla',
    members: ['alice'],
    columns: [
      { name: 'To Do', tasks: [{ title: 'Shortlist three venues', priority: 'HIGH', due: 10, assignees: ['carla'] }] },
      { name: 'In Progress', tasks: [{ title: 'Collect dietary requirements', priority: 'LOW', due: 8, assignees: ['alice'] }] },
      { name: 'Done', isDone: true, tasks: [] },
    ],
  },
];

async function wipe() {
  // Deleting projects cascades to columns, tasks, comments, activity and notifications.
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
}

async function seedProject(spec, users) {
  const project = await prisma.project.create({
    data: {
      name: spec.name,
      description: spec.description,
      color: spec.color,
      ownerId: users[spec.owner].id,
      members: {
        create: [
          { userId: users[spec.owner].id, role: 'OWNER' },
          ...spec.members.map((key) => ({ userId: users[key].id, role: 'MEMBER' })),
        ],
      },
    },
  });

  // Spaces the history out so the seeded feed reads in a believable order.
  let minutes = 60 * 24;
  const log = (actorKey, message, taskId = null) => {
    minutes -= 25;
    return prisma.activity.create({
      data: {
        projectId: project.id,
        actorId: users[actorKey].id,
        taskId,
        message,
        createdAt: minutesAgo(Math.max(minutes, 1)),
      },
    });
  };

  await log(spec.owner, `created the project "${spec.name}"`);

  for (const [columnPosition, columnSpec] of spec.columns.entries()) {
    const column = await prisma.column.create({
      data: {
        projectId: project.id,
        name: columnSpec.name,
        position: columnPosition,
        isDone: Boolean(columnSpec.isDone),
      },
    });

    for (const [position, taskSpec] of columnSpec.tasks.entries()) {
      const task = await prisma.task.create({
        data: {
          projectId: project.id,
          columnId: column.id,
          title: taskSpec.title,
          description: taskSpec.description ?? '',
          priority: taskSpec.priority,
          dueDate: taskSpec.due === undefined ? null : daysFromNow(taskSpec.due),
          completed: Boolean(columnSpec.isDone),
          position,
          creatorId: users[spec.owner].id,
          assignees: { create: taskSpec.assignees.map((key) => ({ userId: users[key].id })) },
        },
      });

      await log(spec.owner, `added "${task.title}" to ${column.name}`, task.id);

      for (const assignee of taskSpec.assignees) {
        if (assignee === spec.owner) continue;
        await prisma.notification.create({
          data: {
            userId: users[assignee].id,
            actorId: users[spec.owner].id,
            type: 'ASSIGNED',
            message: `assigned you to "${task.title}"`,
            projectId: project.id,
            taskId: task.id,
            read: columnSpec.isDone === true,
          },
        });
      }

      for (const comment of taskSpec.comments ?? []) {
        await prisma.comment.create({
          data: {
            taskId: task.id,
            authorId: users[comment.author].id,
            body: comment.body,
            createdAt: minutesAgo(comment.ago),
          },
        });
        await log(comment.author, `commented on "${task.title}"`, task.id);
      }

      if (columnSpec.isDone) await log(spec.owner, `moved "${task.title}" to ${column.name}`, task.id);
    }
  }
}

async function main() {
  const force = process.argv.includes('--force');
  const existingUsers = await prisma.user.count();

  if (existingUsers > 0 && !force) {
    console.log('The database already has data, so seeding was skipped. Use `npm run db:reseed` to wipe and reseed it.');
    return;
  }

  await wipe();

  const passwordHash = await bcrypt.hash(PASSWORD, 10);
  const users = {};
  for (const [key, data] of Object.entries(USERS)) {
    users[key] = await prisma.user.create({ data: { ...data, passwordHash } });
  }

  for (const spec of PROJECTS) await seedProject(spec, users);

  console.log(`Seeded ${PROJECTS.length} projects and ${Object.keys(USERS).length} users.`);
  console.log(`Sign in with alice@example.com, ben@example.com, carla@example.com or dev@example.com. Password: ${PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
