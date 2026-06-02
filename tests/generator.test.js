"use strict";
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
Object.defineProperty(exports, "__esModule", { value: true });
var vitest_1 = require("vitest");
var generator_js_1 = require("../src/generator.js");
var validation_js_1 = require("../src/validation.js");
var smallConfig = {
    seed: 123,
    counts: {
        districts: 1,
        schoolsPerDistrict: 1,
        studentsPerSchool: 2,
        teachersPerSchool: 1,
        adminsPerSchool: 1,
        parentsPerStudent: 1,
        coursesPerSchool: 2,
        classesPerSchool: 2
    }
};
(0, vitest_1.describe)("generateOneRosterDataset", function () {
    (0, vitest_1.it)("generates deterministic datasets", function () {
        (0, vitest_1.expect)((0, generator_js_1.generateOneRosterDataset)(smallConfig)).toEqual((0, generator_js_1.generateOneRosterDataset)(smallConfig));
    });
    (0, vitest_1.it)("generates a valid bulk roster graph", function () {
        var dataset = (0, generator_js_1.generateOneRosterDataset)(smallConfig);
        (0, vitest_1.expect)((0, validation_js_1.validateOneRosterDataset)(dataset).errors).toEqual([]);
    });
    (0, vitest_1.it)("generates a valid delta roster graph", function () {
        var dataset = (0, generator_js_1.generateOneRosterDataset)(__assign(__assign({}, smallConfig), { mode: "delta" }));
        (0, vitest_1.expect)((0, validation_js_1.validateOneRosterDataset)(dataset, { mode: "delta" }).errors).toEqual([]);
    });
    (0, vitest_1.it)("treats named districts and schools as minimum generated entities", function () {
        var dataset = (0, generator_js_1.generateOneRosterDataset)({
            seed: 77,
            districtNames: ["Anderson School District Five", "Greenville County Schools"],
            schoolNames: ["T.L. Hanna High School", "Westside High School"],
            counts: {
                districts: 1,
                schoolsPerDistrict: 1,
                studentsPerSchool: 1,
                teachersPerSchool: 1,
                adminsPerSchool: 0,
                parentsPerStudent: 0,
                coursesPerSchool: 1,
                classesPerSchool: 1
            }
        });
        (0, vitest_1.expect)(dataset.orgs.filter(function (org) { return org.type === "district"; }).map(function (org) { return org.name; })).toEqual([
            "Anderson School District Five",
            "Greenville County Schools"
        ]);
        (0, vitest_1.expect)(dataset.orgs.filter(function (org) { return org.type === "school"; }).map(function (org) { return org.name; })).toEqual([
            "T.L. Hanna High School",
            "Westside High School"
        ]);
        (0, vitest_1.expect)((0, validation_js_1.validateOneRosterDataset)(dataset).errors).toEqual([]);
    });
    (0, vitest_1.it)("fills the difference when counts request more entities than named lists", function () {
        var dataset = (0, generator_js_1.generateOneRosterDataset)({
            seed: 78,
            districtNames: ["Anderson School District Five"],
            schoolNames: ["T.L. Hanna High School"],
            counts: {
                districts: 2,
                schoolsPerDistrict: 2,
                studentsPerSchool: 1,
                teachersPerSchool: 1,
                adminsPerSchool: 0,
                parentsPerStudent: 0,
                coursesPerSchool: 1,
                classesPerSchool: 1
            }
        });
        (0, vitest_1.expect)(dataset.orgs.filter(function (org) { return org.type === "district"; })).toHaveLength(2);
        (0, vitest_1.expect)(dataset.orgs.filter(function (org) { return org.type === "school"; })).toHaveLength(4);
        (0, vitest_1.expect)(dataset.orgs.map(function (org) { return org.name; })).toContain("Anderson School District Five");
        (0, vitest_1.expect)(dataset.orgs.map(function (org) { return org.name; })).toContain("T.L. Hanna High School");
        (0, vitest_1.expect)((0, validation_js_1.validateOneRosterDataset)(dataset).errors).toEqual([]);
    });
    (0, vitest_1.it)("supports per-school defaults for counts and district assignment", function () {
        var dataset = (0, generator_js_1.generateOneRosterDataset)({
            seed: 79,
            counts: {
                districts: 0,
                schoolsPerDistrict: 0,
                studentsPerSchool: 1,
                teachersPerSchool: 1,
                adminsPerSchool: 0,
                parentsPerStudent: 0,
                coursesPerSchool: 1,
                classesPerSchool: 1
            },
            schoolDefaults: [
                {
                    name: "T.L. Hanna High School",
                    districtName: "Anderson School District Five",
                    counts: {
                        studentsPerSchool: 3,
                        teachersPerSchool: 2,
                        adminsPerSchool: 1,
                        parentsPerStudent: 2,
                        coursesPerSchool: 2,
                        classesPerSchool: 2
                    }
                }
            ]
        });
        var district = dataset.orgs.find(function (org) { return org.name === "Anderson School District Five"; });
        var school = dataset.orgs.find(function (org) { return org.name === "T.L. Hanna High School"; });
        (0, vitest_1.expect)(district === null || district === void 0 ? void 0 : district.type).toBe("district");
        (0, vitest_1.expect)(school === null || school === void 0 ? void 0 : school.type).toBe("school");
        (0, vitest_1.expect)(school === null || school === void 0 ? void 0 : school.parentSourcedId).toBe(district === null || district === void 0 ? void 0 : district.sourcedId);
        (0, vitest_1.expect)(dataset.users.filter(function (user) { return user.role === "student"; })).toHaveLength(3);
        (0, vitest_1.expect)(dataset.users.filter(function (user) { return user.role === "teacher"; })).toHaveLength(2);
        (0, vitest_1.expect)(dataset.users.filter(function (user) { return user.role === "administrator"; })).toHaveLength(1);
        (0, vitest_1.expect)(dataset.users.filter(function (user) { return user.role === "parent"; })).toHaveLength(6);
        (0, vitest_1.expect)(dataset.courses).toHaveLength(2);
        (0, vitest_1.expect)(dataset.classes).toHaveLength(2);
        (0, vitest_1.expect)((0, validation_js_1.validateOneRosterDataset)(dataset).errors).toEqual([]);
    });
    (0, vitest_1.it)("uses school default domains for generated school users", function () {
        var dataset = (0, generator_js_1.generateOneRosterDataset)({
            seed: 80,
            counts: {
                districts: 0,
                schoolsPerDistrict: 0,
                studentsPerSchool: 2,
                teachersPerSchool: 1,
                adminsPerSchool: 1,
                parentsPerStudent: 1,
                coursesPerSchool: 1,
                classesPerSchool: 1
            },
            schoolDefaults: [
                {
                    name: "T.L. Hanna High School",
                    districtName: "Anderson School District Five",
                    domain: "students.anderson5.net"
                }
            ]
        });
        (0, vitest_1.expect)(dataset.users).toHaveLength(6);
        (0, vitest_1.expect)(dataset.users.every(function (user) { return user.email.endsWith("@students.anderson5.net"); })).toBe(true);
        (0, vitest_1.expect)((0, validation_js_1.validateOneRosterDataset)(dataset).errors).toEqual([]);
    });
    (0, vitest_1.it)("can generate selected files for partial delta payloads", function () {
        var dataset = (0, generator_js_1.generateOneRosterDataset)({
            mode: "delta",
            files: ["users", "enrollments"],
            counts: {
                districts: 1,
                schoolsPerDistrict: 1,
                studentsPerSchool: 2,
                teachersPerSchool: 1,
                adminsPerSchool: 0,
                parentsPerStudent: 0,
                coursesPerSchool: 1,
                classesPerSchool: 1
            }
        });
        (0, vitest_1.expect)(dataset.users.length).toBeGreaterThan(0);
        (0, vitest_1.expect)(dataset.enrollments.length).toBeGreaterThan(0);
        (0, vitest_1.expect)(dataset.orgs).toEqual([]);
        (0, vitest_1.expect)(dataset.classes).toEqual([]);
        (0, vitest_1.expect)(dataset.manifest).toEqual(vitest_1.expect.arrayContaining([
            { propertyName: "file.users", value: "delta" },
            { propertyName: "file.enrollments", value: "delta" },
            { propertyName: "file.orgs", value: "absent" },
            { propertyName: "file.classes", value: "absent" }
        ]));
        (0, vitest_1.expect)((0, validation_js_1.validateOneRosterDataset)(dataset).errors).toEqual([]);
    });
    (0, vitest_1.it)("rejects unsupported selected files", function () {
        (0, vitest_1.expect)(function () {
            return (0, generator_js_1.generateOneRosterDataset)({
                files: ["enrolments"]
            });
        }).toThrow("Unsupported OneRoster generated file");
    });
});
