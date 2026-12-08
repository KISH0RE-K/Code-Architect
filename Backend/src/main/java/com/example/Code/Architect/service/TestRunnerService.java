package com.example.Code.Architect.service;

import com.example.Code.Architect.dto.request.DebugFixRequestDTO;
import com.example.Code.Architect.dto.response.DebugFixResponseDTO;
import com.example.Code.Architect.dto.response.TestReportDTO;

public interface TestRunnerService {

    TestReportDTO runTests(Long projectId);

    DebugFixResponseDTO fixWithAI(Long projectId, DebugFixRequestDTO request);
}