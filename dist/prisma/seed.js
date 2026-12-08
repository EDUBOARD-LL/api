import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
    const studentPass = await bcrypt.hash('Etudiant123!', 12), adminPass = await bcrypt.hash('Admin123!', 12);
    const admin = await prisma.user.upsert({ where: { email: 'admin@eduboard.cm' }, update: {}, create: { name: 'Administrateur EDUBOARD', email: 'admin@eduboard.cm', passwordHash: adminPass, role: 'ADMIN' } });
    const student = await prisma.user.upsert({ where: { email: 'etudiant@eduboard.cm' }, update: {}, create: { name: 'Amina Ngu', email: 'etudiant@eduboard.cm', passwordHash: studentPass, role: 'STUDENT', student: { create: { matricule: 'EDU2026001', program: 'Génie Informatique', level: 'GI5', className: 'GI5-A', academicYear: '2026-2027' } } }, include: { student: true } });
    const profile = await prisma.student.findUnique({ where: { userId: student.id } });
    const courseData = [['Développement Web', 'INF501', 3], ['Bases de données', 'INF502', 2], ['Algorithmique avancée', 'INF503', 3], ['Réseaux informatiques', 'INF504', 2]];
    const courses = [];
    for (const [name, code, coefficient] of courseData)
        courses.push(await prisma.course.upsert({ where: { code }, update: {}, create: { name, code, coefficient: Number(coefficient) } }));
    const teacher = await prisma.teacher.upsert({ where: { id: 'teacher-demo' }, update: {}, create: { id: 'teacher-demo', name: 'M. Tchoumi' } });
    const room = await prisma.room.upsert({ where: { name: 'Salle B204' }, update: {}, create: { name: 'Salle B204', capacity: 40 } });
    if (profile) {
        for (let i = 0; i < courses.length; i++) {
            await prisma.grade.upsert({ where: { courseId_studentId_semester: { courseId: courses[i].id, studentId: profile.id, semester: 'S5' } }, update: {}, create: { courseId: courses[i].id, studentId: profile.id, semester: 'S5', score: [16, 14, 15, 13.5][i], coefficient: [3, 2, 3, 2][i], status: 'PUBLISHED', publishedAt: new Date() } });
        }
        const existing = await prisma.timetable.count();
        if (!existing)
            for (let i = 0; i < courses.length; i++)
                await prisma.timetable.create({ data: { courseId: courses[i].id, teacherId: teacher.id, roomId: room.id, date: new Date(Date.now() + i * 86400000), startTime: i % 2 ? '10:30' : '08:00', endTime: i % 2 ? '12:30' : '10:00', type: i % 2 ? 'TP' : 'CM', groupName: 'GI5-A' } });
        const n = await prisma.notification.count({ where: { userId: student.id } });
        if (!n)
            await prisma.notification.createMany({ data: [{ userId: student.id, title: 'Bienvenue sur EDUBOARD', body: 'Votre espace étudiant est prêt.', type: 'GENERAL' }, { userId: student.id, title: 'Calendrier des évaluations', body: 'Consultez les prochaines échéances.', type: 'ANNOUNCEMENT' }] });
    }
    if (!(await prisma.announcement.count()))
        await prisma.announcement.createMany({ data: [
                { title: 'Bienvenue sur EDUBOARD', body: 'Retrouvez vos informations universitaires au même endroit.', category: 'GENERAL', important: true, status: 'PUBLISHED' },
                { title: 'Calendrier des évaluations', body: 'Le calendrier des évaluations du semestre est disponible auprès de votre administration.', category: 'ACADEMIC', important: true, status: 'PUBLISHED' },
                { title: 'Réunion pédagogique', body: 'Une réunion pédagogique est prévue cette semaine.', category: 'EVENT', status: 'PUBLISHED' }
            ] });
    if (!(await prisma.resource.count()))
        await prisma.resource.createMany({ data: [
                { title: 'Introduction au développement web', description: 'Support de cours — HTML, CSS et JavaScript.', type: 'PDF', author: 'Équipe pédagogique', subject: 'Développement Web' },
                { title: 'Travaux dirigés SQL', description: 'Série de travaux dirigés et exercices.', type: 'TD', author: 'Département informatique', subject: 'Bases de données' },
                { title: 'Fiche de révision algorithmique', description: 'Notions essentielles et exercices corrigés.', type: 'FICHE', author: 'Équipe pédagogique', subject: 'Algorithmique avancée' }
            ] });
    console.log('Seed EDUBOARD terminé.', { admin: admin.email, student: student.email });
}
main().catch(e => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
