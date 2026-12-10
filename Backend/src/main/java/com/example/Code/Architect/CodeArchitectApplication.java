package com.example.Code.Architect;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class CodeArchitectApplication {

	static {
		System.setProperty("java.net.preferIPv4Stack", "true");
		System.setProperty("java.net.preferIPv6Addresses", "false");
	}

	public static void main(String[] args) {
		SpringApplication.run(CodeArchitectApplication.class, args);
	}

}