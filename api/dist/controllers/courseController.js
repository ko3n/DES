import { CourseService } from "../services/courseService";
export class CourseController {
    static list(req, res) {
        const payload = CourseService.listCourses();
        res.json({ data: payload, count: payload.length });
    }
}
