import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import iconBook from '../../../assets/figma/modal-book.svg';
import iconCalendar from '../../../assets/figma/modal-calendar.svg';
import iconCap from '../../../assets/figma/modal-cap.svg';
import iconHash from '../../../assets/figma/modal-hash.svg';
import iconSchool from '../../../assets/figma/modal-school.svg';
import iconUser from '../../../assets/figma/modal-user.svg';
import { majorLabel, selectableMajors, useMajors, useMyAcademic, useSubjects, useUniversities } from '../../academic';
import type { PostFormInput } from '../model/post-schemas';
import {
  LEARNING_MODE_LABELS,
  learningModeSchema,
  NEW_SUBJECT,
  SEMESTER_LABELS,
  semesterSchema,
  SKILL_LEVEL_LABELS,
  skillLevelSchema,
} from '../model/recruitment-schemas';
import styles from './PostFormModal.module.css';

function Section({ title, hint, children, disabled }: { title: string; hint: string; children: ReactNode; disabled?: boolean }) {
  return (
    <fieldset className={styles.academic} disabled={disabled}>
      <legend className={styles.academicHead}>
        <span className={styles.academicTitle}>
          <img src={iconCap} alt="" />
          {title}
        </span>
        <span className={styles.academicHint}>{hint}</span>
      </legend>
      {children}
    </fieldset>
  );
}

function Field({ label, required, error, children, wide }: { label: string; required?: boolean; error?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={wide ? `${styles.field} ${styles.wide}` : styles.field}>
      <span className={styles.label}>
        {label} {required ? <span className={styles.required}>*</span> : <span className={styles.optional}>(tùy chọn)</span>}
      </span>
      {children}
      {error && <span className={styles.fieldError}>{error}</span>}
    </label>
  );
}

/** Ô nhập dạng chip: gõ rồi Enter để thêm, bấm chip để bỏ. */
function ChipInput({ value, onChange, placeholder, label }: { value: string[]; onChange: (next: string[]) => void; placeholder: string; label: string }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const item = draft.trim();
    if (item && !value.some((v) => v.toLowerCase() === item.toLowerCase())) onChange([...value, item]);
    setDraft('');
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add();
    }
  };
  return (
    <div className={styles.chipBox}>
      {value.map((item) => (
        <button key={item} type="button" className={`${styles.tag} ${styles.accent}`} onClick={() => onChange(value.filter((v) => v !== item))} aria-label={`Bỏ ${item}`}>
          {item} ×
        </button>
      ))}
      <input
        className={styles.chipInput}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKey}
        onBlur={add}
        placeholder={placeholder}
        aria-label={label}
      />
    </div>
  );
}

/** Find Teammate (BR-F05-02): tên project, tech stack, vai trò × số người, trình độ, thời lượng. */
export function ProjectFields() {
  const { register, control, formState } = useFormContext<PostFormInput>();
  const errors = formState.errors.project;
  const roles = useFieldArray({ control, name: 'project.roles' });
  const roleValues = useWatch({ control, name: 'project.roles' });
  const total = roleValues.reduce((sum, r) => sum + (Number(r.count) || 0), 0);

  return (
    <Section title="Thông tin project" hint="Hỗ trợ lọc & ghép nhóm">
      <div className={styles.grid}>
        <Field label="Tên project" required error={errors?.projectName?.message} wide>
          <input className={styles.input} placeholder="vd: Expense Tracker" aria-invalid={errors?.projectName ? true : undefined} {...register('project.projectName')} />
        </Field>
        <div className={`${styles.field} ${styles.wide}`}>
          <span className={styles.label}>
            Tech stack <span className={styles.required}>*</span>
          </span>
          <Controller
            control={control}
            name="project.techStack"
            render={({ field }) => <ChipInput value={field.value} onChange={field.onChange} placeholder="vd: React, Enter để thêm" label="Thêm công nghệ" />}
          />
          {errors?.techStack && <span className={styles.fieldError}>{errors.techStack.message}</span>}
        </div>
      </div>

      <div className={styles.field}>
        <span className={styles.labelRow}>
          <span className={styles.label}>
            Vai trò cần tuyển <span className={styles.required}>*</span>
          </span>
          <span className={styles.labelGreen}>Tổng: {total} người</span>
        </span>
        <ul className={styles.rows}>
          {roles.fields.map((row, index) => (
            <li key={row.id} className={styles.row}>
              <input className={styles.input} placeholder="vd: Frontend" aria-label={`Vai trò ${index + 1}`} {...register(`project.roles.${index}.role`)} />
              <input
                className={`${styles.input} ${styles.count}`}
                type="number"
                min={1}
                max={10}
                aria-label={`Số người cho vai trò ${index + 1}`}
                {...register(`project.roles.${index}.count`, { valueAsNumber: true })}
              />
              <button type="button" className={styles.rowRemove} onClick={() => roles.remove(index)} disabled={roles.fields.length === 1} aria-label={`Bỏ vai trò ${index + 1}`}>
                ×
              </button>
              {(errors?.roles?.[index]?.role || errors?.roles?.[index]?.count) && (
                <span className={`${styles.fieldError} ${styles.rowError}`}>{errors.roles[index]?.role?.message ?? errors.roles[index]?.count?.message}</span>
              )}
            </li>
          ))}
        </ul>
        {roles.fields.length < 5 && (
          <button type="button" className={styles.addRow} onClick={() => roles.append({ role: '', count: 1 })}>
            + Thêm vai trò
          </button>
        )}
        {(errors?.roles?.message ?? errors?.roles?.root?.message) && (
          <span className={styles.fieldError}>{errors.roles.message ?? errors.roles.root?.message}</span>
        )}
      </div>

      <div className={styles.grid}>
        <div className={styles.field}>
          <span className={styles.label}>
            Yêu cầu trình độ <span className={styles.optional}>(tùy chọn)</span>
          </span>
          <Controller
            control={control}
            name="project.levels"
            render={({ field }) => (
              <span className={styles.checks}>
                {skillLevelSchema.options.map((level) => (
                  <label key={level} className={styles.check}>
                    <input
                      type="checkbox"
                      checked={field.value.includes(level)}
                      onChange={(event) =>
                        field.onChange(event.target.checked ? [...field.value, level] : field.value.filter((l) => l !== level))
                      }
                    />
                    {SKILL_LEVEL_LABELS[level]}
                  </label>
                ))}
              </span>
            )}
          />
        </div>
        <Field label="Thời lượng" error={errors?.duration?.message}>
          <input className={styles.input} placeholder="vd: 2 tháng" {...register('project.duration')} />
        </Field>
      </div>
    </Section>
  );
}

interface StudyGroupFieldsProps {
  /** Sửa bài: môn đã chọn có thể không nằm trong danh sách môn của ngành → vẫn hiện tên. */
  current: { subjectId: string; subjectName: string; majorId: string | null } | null;
  isEditing: boolean;
}

/** Find Study Group (BR-F05-08…11): trường/ngành mặc định theo hồ sơ, môn học, lớp, lịch, số người. */
export function StudyGroupFields({ current, isEditing }: StudyGroupFieldsProps) {
  const { register, control, setValue, getValues, formState } = useFormContext<PostFormInput>();
  const errors = formState.errors.studyGroup;
  const [universityId, majorId, subjectId, classBased] = useWatch({
    control,
    name: ['studyGroup.universityId', 'studyGroup.majorId', 'studyGroup.subjectId', 'studyGroup.classBased'],
  });
  const academic = useMyAcademic();
  const universities = useUniversities();
  const majors = useMajors(universityId, isEditing);
  const subjects = useSubjects(universityId, majorId);

  // Bài mới: điền sẵn trường theo hồ sơ học thuật (nếu người dùng chưa chọn).
  const profile = !isEditing && academic.state.status === 'success' ? academic.state.data : null;
  useEffect(() => {
    if (profile?.universityId && !getValues('studyGroup.universityId')) {
      setValue('studyGroup.universityId', profile.universityId);
    }
  }, [profile, getValues, setValue]);

  const majorList = majors.state.status === 'success' ? selectableMajors(majors.state.data, isEditing ? current?.majorId : null) : null;
  // Điền sẵn ngành một lần, chỉ khi ngành trong hồ sơ còn mở; ngành cũ thì để trống cho người dùng tự chọn (BR-F14b-21).
  const majorPrefilled = useRef(false);
  const openMajorId =
    profile && profile.universityId === universityId && majorList?.some((m) => m.id === profile.majorId)
      ? profile.majorId
      : null;
  useEffect(() => {
    if (!openMajorId || majorPrefilled.current) return;
    majorPrefilled.current = true;
    if (!getValues('studyGroup.majorId')) setValue('studyGroup.majorId', openMajorId);
  }, [openMajorId, getValues, setValue]);

  const subjectList = subjects.state.status === 'success' ? subjects.state.data : [];
  const showCurrent = current && !subjectList.some((s) => s.id === current.subjectId);

  return (
    <Section title="Thông tin nhóm học" hint="Hỗ trợ lọc & ghép nhóm">
      <div className={styles.grid}>
        <Field label="Trường" required error={errors?.universityId?.message}>
          <span className={styles.inputWrap}>
            <img src={iconSchool} alt="" className={styles.inputIcon} />
            {/* value gắn với state: danh sách tải sau khi điền sẵn vẫn hiện đúng lựa chọn. */}
            <select
              className={styles.input}
              value={universityId}
              {...register('studyGroup.universityId', {
                onChange: () => {
                  setValue('studyGroup.majorId', '');
                  setValue('studyGroup.subjectId', '');
                },
              })}
            >
              <option value="">Chọn trường</option>
              {universities.state.status === 'success' &&
                universities.state.data.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
          </span>
        </Field>
        <Field label="Ngành" error={errors?.majorId?.message}>
          <span className={styles.inputWrap}>
            <img src={iconCap} alt="" className={styles.inputIcon} />
            <select className={styles.input} value={majorId} {...register('studyGroup.majorId', { onChange: () => setValue('studyGroup.subjectId', '') })}>
              <option value="">Chọn ngành</option>
              {majorList?.map((m) => (
                <option key={m.id} value={m.id}>
                  {majorLabel(m)}
                </option>
              ))}
            </select>
          </span>
        </Field>
        <Field label="Môn học" required error={errors?.subjectId?.message}>
          <span className={styles.inputWrap}>
            <img src={iconBook} alt="" className={styles.inputIcon} />
            <select className={styles.input} value={subjectId} aria-invalid={errors?.subjectId ? true : undefined} {...register('studyGroup.subjectId')}>
              <option value="">{subjects.state.status === 'loading' ? 'Đang tải môn…' : 'Chọn môn học'}</option>
              {showCurrent && <option value={current.subjectId}>{current.subjectName}</option>}
              {subjectList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code ? `${s.code} – ${s.name}` : s.name}
                </option>
              ))}
              <option value={NEW_SUBJECT}>Môn khác (nhập tên)…</option>
            </select>
          </span>
        </Field>
        {subjectId === NEW_SUBJECT && (
          <Field label="Tên môn mới" required error={errors?.newSubjectName?.message}>
            <input className={styles.input} placeholder="vd: Cơ sở dữ liệu nâng cao" aria-invalid={errors?.newSubjectName ? true : undefined} {...register('studyGroup.newSubjectName')} />
          </Field>
        )}
        <Field label="Hình thức học" required>
          <select className={styles.input} {...register('studyGroup.learningMode')}>
            {learningModeSchema.options.map((mode) => (
              <option key={mode} value={mode}>
                {LEARNING_MODE_LABELS[mode]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Năm học" required error={errors?.academicYear?.message}>
          <span className={styles.inputWrap}>
            <img src={iconCalendar} alt="" className={styles.inputIcon} />
            <input className={styles.input} placeholder="vd: 2026-2027" aria-invalid={errors?.academicYear ? true : undefined} {...register('studyGroup.academicYear')} />
          </span>
        </Field>
        <Field label="Học kỳ" required>
          <select className={styles.input} {...register('studyGroup.semester')}>
            {semesterSchema.options.map((s) => (
              <option key={s} value={s}>
                {SEMESTER_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Số bạn cần tìm" required error={errors?.maxMembers?.message}>
          <input className={styles.input} type="number" min={1} max={20} aria-invalid={errors?.maxMembers ? true : undefined} {...register('studyGroup.maxMembers', { valueAsNumber: true })} />
        </Field>
      </div>

      <label className={styles.check}>
        <input type="checkbox" {...register('studyGroup.classBased')} />
        Nhóm theo lớp học phần (có giảng viên và mã lớp)
      </label>
      {classBased && (
        <div className={styles.grid}>
          <Field label="Giảng viên" required error={errors?.teacher?.message}>
            <span className={styles.inputWrap}>
              <img src={iconUser} alt="" className={styles.inputIcon} />
              <input className={styles.input} placeholder="vd: Nguyễn Văn A" aria-invalid={errors?.teacher ? true : undefined} {...register('studyGroup.teacher')} />
            </span>
          </Field>
          <Field label="Mã lớp" required error={errors?.classCode?.message}>
            <span className={styles.inputWrap}>
              <img src={iconHash} alt="" className={styles.inputIcon} />
              <input className={styles.input} placeholder="vd: DB01" aria-invalid={errors?.classCode ? true : undefined} {...register('studyGroup.classCode')} />
            </span>
          </Field>
        </div>
      )}

      <div className={styles.grid}>
        <Field label="Mục tiêu" error={errors?.goal?.message}>
          <input className={styles.input} placeholder="vd: Ôn giữa kỳ" {...register('studyGroup.goal')} />
        </Field>
        <Field label="Lịch học" error={errors?.schedule?.message}>
          <input className={styles.input} placeholder="vd: T3 / T5 — 20:00" {...register('studyGroup.schedule')} />
        </Field>
      </div>
    </Section>
  );
}

/** Find Project: kỹ năng (kèm trình độ), vai trò mong muốn, thời gian rảnh. Không sửa được sau khi đăng. */
export function SeekingFields({ disabled }: { disabled: boolean }) {
  const { register, control, formState } = useFormContext<PostFormInput>();
  const errors = formState.errors.seeking;
  const skills = useFieldArray({ control, name: 'seeking.skills' });

  return (
    <Section title="Hồ sơ tìm project" hint={disabled ? 'Không sửa được sau khi đăng' : 'Giúp nhóm tìm thấy bạn'} disabled={disabled}>
      <div className={styles.field}>
        <span className={styles.label}>
          Kỹ năng <span className={styles.required}>*</span>
        </span>
        <ul className={styles.rows}>
          {skills.fields.map((row, index) => (
            <li key={row.id} className={styles.row}>
              <input className={styles.input} placeholder="vd: React" aria-label={`Kỹ năng ${index + 1}`} {...register(`seeking.skills.${index}.name`)} />
              <select className={`${styles.input} ${styles.level}`} aria-label={`Trình độ kỹ năng ${index + 1}`} {...register(`seeking.skills.${index}.level`)}>
                <option value="">Trình độ</option>
                {skillLevelSchema.options.map((level) => (
                  <option key={level} value={level}>
                    {SKILL_LEVEL_LABELS[level]}
                  </option>
                ))}
              </select>
              <button type="button" className={styles.rowRemove} onClick={() => skills.remove(index)} disabled={skills.fields.length === 1} aria-label={`Bỏ kỹ năng ${index + 1}`}>
                ×
              </button>
              {errors?.skills?.[index]?.name && <span className={`${styles.fieldError} ${styles.rowError}`}>{errors.skills[index]?.name?.message}</span>}
            </li>
          ))}
        </ul>
        {skills.fields.length < 10 && !disabled && (
          <button type="button" className={styles.addRow} onClick={() => skills.append({ name: '', level: '' })}>
            + Thêm kỹ năng
          </button>
        )}
        {errors?.skills?.message && <span className={styles.fieldError}>{errors.skills.message}</span>}
      </div>
      <div className={styles.grid}>
        <Field label="Vai trò mong muốn" required error={errors?.desiredRole?.message}>
          <input className={styles.input} placeholder="vd: Backend" aria-invalid={errors?.desiredRole ? true : undefined} {...register('seeking.desiredRole')} />
        </Field>
        <Field label="Thời gian rảnh" error={errors?.availableTime?.message}>
          <input className={styles.input} placeholder="vd: 10 giờ/tuần" {...register('seeking.availableTime')} />
        </Field>
      </div>
    </Section>
  );
}
