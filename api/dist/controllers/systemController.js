import { SystemService } from "../services/systemService";
export class SystemController {
    static health(_, res) {
        res.json({
            timestamp: new Date().toISOString(),
            features: SystemService.getStatus(),
        });
    }
}
