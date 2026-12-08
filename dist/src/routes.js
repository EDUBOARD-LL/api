import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from './prisma.js';
import { authenticate, adminOnly } from './middleware.js';
const router = Router();
const asyncRoute = (fn) => (req, res, next) => { Promise.resolve(fn(req, res, next)).catch(next); };
const userSelect = { id: true, name: true, email: true, role: true, student: { select: { matricule: true, program: true, level: true, className: true, academicYear: true } } };
const tokenFor = (u) => jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET || 'dev-secret', { expiresIn: (process.env.JWT_EXPIRES_IN || '7d') });
// Authentification
router.post('/auth/login', asyncRoute(async (req, res) => {
    const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse(req.body);
    if (!parsed.success)
        return res.status(400).json({ message: 'Adresse e-mail ou mot de passe invalide.' });
    const u = await prisma.user.findUnique({ where: { email: parsed.data.email.toLowerCase() }, include: { student: true } });
    if (!u || !u.isActive || !(await bcrypt.compare(parsed.data.password, u.passwordHash)))
        return res.status(401).json({ message: 'Identifiants incorrects.' });
    res.json({ token: tokenFor(u), user: { id: u.id, name: u.name, email: u.email, role: u.role, student: u.student } });
}));
router.get('/auth/me', authenticate, asyncRoute(async (req, res) => { res.json(await prisma.user.findUnique({ where: { id: req.user.id }, select: userSelect })); }));
router.post('/auth/change-password', authenticate, asyncRoute(async (req, res) => {
    const p = z.object({ currentPassword: z.string(), newPassword: z.string().min(8) }).parse(req.body);
    const u = await prisma.user.findUniqueOrThrow({ where: { id: req.user.id } });
    if (!await bcrypt.compare(p.currentPassword, u.passwordHash))
        return res.status(400).json({ message: 'Mot de passe actuel incorrect.' });
    await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(p.newPassword, 12) } });
    res.json({ message: 'Mot de passe modifié.' });
}));
router.post('/auth/forgot-password', (_req, res) => res.json({ message: 'Si le compte existe, les instructions seront transmises par le canal institutionnel configuré.' }));
router.use(authenticate);
// Tableau de bord
router.get('/dashboard', asyncRoute(async (req, res) => {
    const student = await prisma.student.findUnique({ where: { userId: req.user.id } });
    const [sessions, announcements, resources, unread, grades] = await Promise.all([
        student ? prisma.timetable.findMany({ where: { groupName: student.className, date: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } }, include: { course: true, teacher: true, room: true }, orderBy: { date: 'asc' }, take: 5 }) : Promise.resolve([]),
        prisma.announcement.findMany({ where: { status: 'PUBLISHED' }, orderBy: { createdAt: 'desc' }, take: 4 }),
        prisma.resource.count(), prisma.notification.count({ where: { userId: req.user.id, read: false } }),
        student ? prisma.grade.findMany({ where: { studentId: student.id, status: 'PUBLISHED', score: { not: null } } }) : Promise.resolve([])
    ]);
    const average = grades.length ? Number((grades.reduce((a, g) => a + (g.score || 0), 0) / grades.length).toFixed(2)) : '—';
    res.json({ stats: { courses: sessions.length, average, resources, unread }, sessions, announcements });
}));
// Profil
router.get('/profile', asyncRoute(async (req, res) => res.json(await prisma.user.findUnique({ where: { id: req.user.id }, select: userSelect }))));
router.patch('/profile', asyncRoute(async (req, res) => {
    const p = z.object({ name: z.string().min(2).max(100) }).parse(req.body);
    res.json(await prisma.user.update({ where: { id: req.user.id }, data: { name: p.name }, select: userSelect }));
}));
// Emploi du temps
router.get('/timetable', asyncRoute(async (req, res) => {
    const student = await prisma.student.findUnique({ where: { userId: req.user.id } });
    const where = {};
    if (req.query.from || req.query.to)
        where.date = { ...(req.query.from ? { gte: new Date(String(req.query.from)) } : {}), ...(req.query.to ? { lte: new Date(String(req.query.to)) } : {}) };
    if (student)
        where.groupName = student.className;
    res.json(await prisma.timetable.findMany({ where, include: { course: true, teacher: true, room: true }, orderBy: [{ date: 'asc' }, { startTime: 'asc' }] }));
}));
// Notes
router.get('/grades', asyncRoute(async (req, res) => {
    const student = await prisma.student.findUnique({ where: { userId: req.user.id } });
    if (!student)
        return res.json([]);
    res.json(await prisma.grade.findMany({ where: { studentId: student.id, status: 'PUBLISHED' }, include: { course: true }, orderBy: { semester: 'desc' } }));
}));
// Annonces
router.get('/announcements', asyncRoute(async (req, res) => {
    const where = { status: 'PUBLISHED' };
    if (req.query.category)
        where.category = String(req.query.category).toUpperCase();
    res.json(await prisma.announcement.findMany({ where, orderBy: [{ important: 'desc' }, { createdAt: 'desc' }] }));
}));
router.get('/announcements/:id', asyncRoute(async (req, res) => { const a = await prisma.announcement.findUnique({ where: { id: String(req.params.id) } }); if (!a || a.status !== 'PUBLISHED')
    return res.status(404).json({ message: 'Annonce introuvable.' }); res.json(a); }));
// Ressources
router.get('/resources', asyncRoute(async (req, res) => {
    const where = {};
    if (req.query.search)
        where.OR = [{ title: { contains: String(req.query.search) } }, { description: { contains: String(req.query.search) } }, { subject: { contains: String(req.query.search) } }];
    if (req.query.type)
        where.type = String(req.query.type);
    res.json(await prisma.resource.findMany({ where, include: { course: true }, orderBy: { createdAt: 'desc' } }));
}));
router.get('/resources/:id', asyncRoute(async (req, res) => { const r = await prisma.resource.findUnique({ where: { id: String(req.params.id) }, include: { course: true } }); if (!r)
    return res.status(404).json({ message: 'Ressource introuvable.' }); res.json(r); }));
// Notifications
router.get('/notifications', asyncRoute(async (req, res) => res.json(await prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' } }))));
router.patch('/notifications/read-all', asyncRoute(async (req, res) => { await prisma.notification.updateMany({ where: { userId: req.user.id, read: false }, data: { read: true } }); res.json({ message: 'Notifications marquées comme lues.' }); }));
router.patch('/notifications/:id/read', asyncRoute(async (req, res) => { const n = await prisma.notification.findFirst({ where: { id: String(req.params.id), userId: req.user.id } }); if (!n)
    return res.status(404).json({ message: 'Notification introuvable.' }); res.json(await prisma.notification.update({ where: { id: n.id }, data: { read: true } })); }));
// Administration
router.get('/admin/dashboard', adminOnly, asyncRoute(async (_req, res) => {
    const [students, announcements, resources] = await Promise.all([prisma.student.count(), prisma.announcement.count(), prisma.resource.count()]);
    res.json({ students, announcements, resources });
}));
router.get('/admin/students', adminOnly, asyncRoute(async (req, res) => {
    const q = String(req.query.search || '');
    res.json(await prisma.user.findMany({ where: { role: 'STUDENT', ...(q ? { OR: [{ name: { contains: q } }, { email: { contains: q } }, { student: { matricule: { contains: q } } }] } : {}) }, select: userSelect, orderBy: { name: 'asc' } }));
}));
router.post('/admin/students', adminOnly, asyncRoute(async (req, res) => {
    const p = z.object({ name: z.string().min(2), email: z.string().email(), password: z.string().min(8), matricule: z.string(), program: z.string(), level: z.string(), className: z.string(), academicYear: z.string() }).parse(req.body);
    const user = await prisma.user.create({ data: { name: p.name, email: p.email.toLowerCase(), passwordHash: await bcrypt.hash(p.password, 12), role: 'STUDENT', student: { create: { matricule: p.matricule, program: p.program, level: p.level, className: p.className, academicYear: p.academicYear } } }, select: userSelect });
    res.status(201).json(user);
}));
router.patch('/admin/students/:id/status', adminOnly, asyncRoute(async (req, res) => {
    const active = z.boolean().parse(req.body.active);
    res.json(await prisma.user.update({ where: { id: String(req.params.id) }, data: { isActive: active }, select: { id: true, name: true, email: true, isActive: true } }));
}));
router.post('/admin/announcements', adminOnly, asyncRoute(async (req, res) => {
    const p = z.object({ title: z.string().min(3), body: z.string().min(3), category: z.enum(['ACADEMIC', 'ADMINISTRATIVE', 'EVENT', 'URGENT', 'GENERAL']).default('GENERAL'), important: z.boolean().default(false), targetProgram: z.string().optional(), targetLevel: z.string().optional() }).parse(req.body);
    const a = await prisma.announcement.create({ data: { ...p, status: 'PUBLISHED' } });
    const users = await prisma.user.findMany({ where: { role: 'STUDENT' }, select: { id: true, student: true } });
    await prisma.notification.createMany({ data: users.filter(u => (!p.targetProgram || u.student?.program === p.targetProgram) && (!p.targetLevel || u.student?.level === p.targetLevel)).map(u => ({ userId: u.id, title: p.title, body: p.body, type: 'ANNOUNCEMENT' })) });
    res.status(201).json(a);
}));
router.patch('/admin/announcements/:id', adminOnly, asyncRoute(async (req, res) => res.json(await prisma.announcement.update({ where: { id: String(req.params.id) }, data: req.body }))));
router.delete('/admin/announcements/:id', adminOnly, asyncRoute(async (req, res) => { await prisma.announcement.update({ where: { id: String(req.params.id) }, data: { status: 'ARCHIVED' } }); res.json({ message: 'Annonce archivée.' }); }));
router.post('/admin/resources', adminOnly, asyncRoute(async (req, res) => {
    const p = z.object({ title: z.string(), description: z.string(), type: z.string(), author: z.string(), fileUrl: z.string().url().optional(), subject: z.string().optional(), semester: z.string().optional(), level: z.string().optional(), courseId: z.string().optional() }).parse(req.body);
    res.status(201).json(await prisma.resource.create({ data: p }));
}));
router.post('/admin/timetable', adminOnly, asyncRoute(async (req, res) => {
    const p = z.object({ date: z.string(), startTime: z.string(), endTime: z.string(), type: z.string(), groupName: z.string().optional(), courseId: z.string(), teacherId: z.string().optional(), roomId: z.string().optional() }).parse(req.body);
    res.status(201).json(await prisma.timetable.create({ data: { ...p, date: new Date(p.date) }, include: { course: true, teacher: true, room: true } }));
}));
export default router;
