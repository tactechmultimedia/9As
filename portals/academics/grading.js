(function (root, factory) {
  const grades = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = grades;
  if (root.window) root.window.NineAsGrades = grades;
})(globalThis, function () {
  function getAcademicGradeSystem(className) {
    const normalized = String(className || '').trim().toLowerCase();
    if (/^(nursery|kindergarten|kg)\b/.test(normalized)) return 'preschool';
    if (/^basic\s*[1-6]$/.test(normalized)) return 'basic';
    if (/^(jhs\s*[1-3]|b[7-9]|basic\s*[7-9])$/.test(normalized)) return 'jhs';
    return 'preschool';
  }

  function scoreValue(marks) {
    if (marks === '' || marks === null || marks === undefined || !Number.isFinite(Number(marks))) return null;
    return Number(marks);
  }

  function preschoolGrade(marks) {
    const score = scoreValue(marks);
    if (score === null) return null;
    if (score >= 80) return { grade: 'A', label: 'Excellent' };
    if (score >= 70) return { grade: 'B', label: 'Very Good' };
    if (score >= 60) return { grade: 'C', label: 'Good' };
    if (score >= 50) return { grade: 'D', label: 'Satisfactory' };
    return { grade: 'F', label: 'Needs Improvement' };
  }

  function basicGrade(marks) {
    const score = scoreValue(marks);
    if (score === null) return null;
    if (score >= 80) return { grade: 'A', label: 'Advanced' };
    if (score >= 70) return { grade: 'P', label: 'Proficient' };
    if (score >= 55) return { grade: 'AP', label: 'Approaching Proficiency' };
    if (score >= 40) return { grade: 'D', label: 'Developing' };
    return { grade: 'B', label: 'Beginning' };
  }

  function jhsGrade(marks) {
    const score = scoreValue(marks);
    if (score === null) return null;
    if (score >= 90) return { grade: 1, label: 'Highest Performance' };
    if (score >= 80) return { grade: 2, label: 'Very Good' };
    if (score >= 70) return { grade: 3, label: 'Good' };
    if (score >= 60) return { grade: 4, label: 'High Average' };
    if (score >= 55) return { grade: 5, label: 'Average' };
    if (score >= 50) return { grade: 6, label: 'Low Average' };
    if (score >= 40) return { grade: 7, label: 'Marginal Pass' };
    if (score >= 35) return { grade: 8, label: 'Weak Pass' };
    return { grade: 9, label: 'Fail' };
  }

  function getAcademicGrade(marks, className) {
    const system = getAcademicGradeSystem(className);
    if (system === 'basic') return basicGrade(marks);
    if (system === 'jhs') return jhsGrade(marks);
    return preschoolGrade(marks);
  }

  function calculateJhsAggregate(subjects) {
    if (!Array.isArray(subjects) || !subjects.length) return null;
    const coreSubjects = ['English Language', 'Mathematics', 'Science', 'Social Studies'];
    const grades = [];
    for (const core of coreSubjects) {
      const subject = subjects.find((item) => item.subjectName?.toLowerCase() === core.toLowerCase());
      const grade = subject ? jhsGrade(subject.total ?? subject.score) : null;
      if (!grade) return null;
      grades.push(grade.grade);
    }
    const remaining = subjects
      .filter((subject) => !coreSubjects.some((core) => core.toLowerCase() === subject.subjectName?.toLowerCase()))
      .map((subject) => jhsGrade(subject.total ?? subject.score)?.grade)
      .filter((grade) => Number.isInteger(grade))
      .sort((left, right) => left - right)
      .slice(0, 2);
    if (remaining.length < 2) return null;
    return [...grades, ...remaining].reduce((sum, grade) => sum + grade, 0);
  }

  return Object.freeze({ getAcademicGradeSystem, getAcademicGrade, calculateJhsAggregate });
});
