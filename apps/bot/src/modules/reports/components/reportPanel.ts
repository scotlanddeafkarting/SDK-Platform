import { PermissionLevel } from '../../../core/permissions/levels.js';
import { defineComponent } from '../../../core/types/Component.js';
import { buildReportModal, REPORT_IDS } from '../reportForm.js';

/** "Report an issue" button on the #report-an-issue panel → the general report form. */
export default defineComponent({
  prefix: REPORT_IDS.panel,
  permission: PermissionLevel.Everyone,
  async execute(interaction) {
    if (!interaction.isButton()) return;
    await interaction.showModal(buildReportModal({ kind: 'general' }));
  },
});
