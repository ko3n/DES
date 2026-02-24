export class SystemService {
    static getStatus() {
        return [
            {
                feature: "Course catalog",
                node: "api",
                status: "online",
                description: "Served through the enrollment API",
            },
            {
                feature: "Authentication UI",
                node: "view",
                status: "online",
                description: "Rendered entirely on the view node",
            },
        ];
    }
}
