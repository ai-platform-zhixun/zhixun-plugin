-- 零行通过。所有移出物理索引的约束都在候选文件发布前全量核验。
SELECT 'core.review.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.review GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.review.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.review c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.review.unique.person_id.review_year.scheme' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.review GROUP BY "person_id", "review_year", "scheme" HAVING count(*)>1
)
UNION ALL
SELECT 'core.assessment.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.assessment GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.assessment.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.assessment c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.assessment.unique.person_id.session_key.indicator' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.assessment GROUP BY "person_id", "session_key", "indicator" HAVING count(*)>1
)
UNION ALL
SELECT 'core.task_role.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.task_role GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.task_role.task_id->core.task' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.task_role c ANTI JOIN core.task p ON p.id=c.task_id WHERE c.task_id IS NOT NULL
)
UNION ALL
SELECT 'core.task_role.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.task_role c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.task_role.duty_id->core.duty' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.task_role c ANTI JOIN core.duty p ON p.id=c.duty_id WHERE c.duty_id IS NOT NULL
)
UNION ALL
SELECT 'core.project_effort.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.project_effort c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.project_effort.project_id->core.project' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.project_effort c ANTI JOIN core.project p ON p.id=c.project_id WHERE c.project_id IS NOT NULL
)
UNION ALL
SELECT 'core.project_effort.home_id->core.org' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.project_effort c ANTI JOIN core.org p ON p.id=c.home_id WHERE c.home_id IS NOT NULL
)
UNION ALL
SELECT 'core.project_effort.service_id->core.org' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.project_effort c ANTI JOIN core.org p ON p.id=c.service_id WHERE c.service_id IS NOT NULL
)
UNION ALL
SELECT 'core.project_effort.unique.person_id.project_id.month_on.role_code.allocation_key' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.project_effort GROUP BY "person_id", "project_id", "month_on", "role_code", "allocation_key" HAVING count(*)>1
)
UNION ALL
SELECT 'core.deliverable.task_id->core.task' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.deliverable c ANTI JOIN core.task p ON p.id=c.task_id WHERE c.task_id IS NOT NULL
)
UNION ALL
SELECT 'core.contributor.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.contributor GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.contributor.deliverable_id->core.deliverable' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.contributor c ANTI JOIN core.deliverable p ON p.id=c.deliverable_id WHERE c.deliverable_id IS NOT NULL
)
UNION ALL
SELECT 'core.contributor.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.contributor c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.contributor.unique.deliverable_id.person_id.role_code' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.contributor GROUP BY "deliverable_id", "person_id", "role_code" HAVING count(*)>1
)
UNION ALL
SELECT 'core.evidence.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.evidence GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.attendance.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.attendance GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.attendance.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.attendance c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.attendance.shift_id->core.shift' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.attendance c ANTI JOIN core.shift p ON p.id=c.shift_id WHERE c.shift_id IS NOT NULL
)
UNION ALL
SELECT 'core.trip.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.trip GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.trip.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.trip c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.trip.unique.person_id.trip_key.leg_key' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.trip GROUP BY "person_id", "trip_key", "leg_key" HAVING count(*)>1
)
UNION ALL
SELECT 'core.work_month.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.work_month GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.work_month.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.work_month c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.work_month.unique.person_id.month_on.scheme' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.work_month GROUP BY "person_id", "month_on", "scheme" HAVING count(*)>1
)
UNION ALL
SELECT 'core.training.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.training c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.training.mentor_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.training c ANTI JOIN core.person p ON p.id=c.mentor_id WHERE c.mentor_id IS NOT NULL
)
UNION ALL
SELECT 'core.training.unique.person_id.session_key' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.training GROUP BY "person_id", "session_key" HAVING count(*)>1
)
UNION ALL
SELECT 'core.training_skill.training_id->core.training' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.training_skill c ANTI JOIN core.training p ON p.id=c.training_id WHERE c.training_id IS NOT NULL
)
UNION ALL
SELECT 'core.training_skill.skill_id->core.skill' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.training_skill c ANTI JOIN core.skill p ON p.id=c.skill_id WHERE c.skill_id IS NOT NULL
)
UNION ALL
SELECT 'core.training_skill.unique.training_id.skill_id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.training_skill GROUP BY "training_id", "skill_id" HAVING count(*)>1
)
UNION ALL
SELECT 'core.practice.person_id->core.person' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.practice c ANTI JOIN core.person p ON p.id=c.person_id WHERE c.person_id IS NOT NULL
)
UNION ALL
SELECT 'core.practice.task_id->core.task' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.practice c ANTI JOIN core.task p ON p.id=c.task_id WHERE c.task_id IS NOT NULL
)
UNION ALL
SELECT 'core.practice.skill_id->core.skill' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.practice c ANTI JOIN core.skill p ON p.id=c.skill_id WHERE c.skill_id IS NOT NULL
)
UNION ALL
SELECT 'core.practice.test_id->core.qualification_test' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.practice c ANTI JOIN core.qualification_test p ON p.id=c.test_id WHERE c.test_id IS NOT NULL
)
UNION ALL
SELECT 'core.practice_link.unique.id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.practice_link GROUP BY id HAVING count(*)>1
)
UNION ALL
SELECT 'core.practice_link.training_skill_id->core.training_skill' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.practice_link c ANTI JOIN core.training_skill p ON p.id=c.training_skill_id WHERE c.training_skill_id IS NOT NULL
)
UNION ALL
SELECT 'core.practice_link.practice_id->core.practice' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.practice_link c ANTI JOIN core.practice p ON p.id=c.practice_id WHERE c.practice_id IS NOT NULL
)
UNION ALL
SELECT 'core.practice_link.unique.training_skill_id.practice_id' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM core.practice_link GROUP BY "training_skill_id", "practice_id" HAVING count(*)>1
)
UNION ALL
SELECT 'ingest.row_ref.unique.batch_id.row_no' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM ingest.row_ref GROUP BY batch_id, row_no HAVING count(*)>1
)
UNION ALL
SELECT 'ingest.row_ref.batch_id->ingest.batch' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM ingest.row_ref c ANTI JOIN ingest.batch p ON p.id=c.batch_id WHERE c.batch_id IS NOT NULL
)
UNION ALL
SELECT 'ingest.input_link.unique.lineage_id.row_id.purpose' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM ingest.input_link GROUP BY lineage_id, row_id, purpose HAVING count(*)>1
)
UNION ALL
SELECT 'ingest.source_detail.orphan' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM ingest.source_detail ANTI JOIN ingest.row_ref USING(batch_id,row_no)
)
UNION ALL
SELECT 'ingest.references.orphan' AS failed_rule WHERE EXISTS (
    SELECT 1 FROM (
    SELECT row_id AS rid FROM ingest.quality_issue WHERE row_id IS NOT NULL
    UNION ALL SELECT row_id FROM ingest.input_link
    UNION ALL SELECT lineage_id FROM ingest.input_link
) AS x ANTI JOIN ingest.lineage l ON x.rid=l.id
);
